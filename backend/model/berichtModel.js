"use strict";

import * as db from "./database.js";
import { istAbgeschlossen } from "../controller/lib/mangelStatus.js";
import { quoteHeute, quoteVor } from "../controller/lib/kennzahlen.js";
import { heuteIso, istVergeben, monatsende, plusMonate, plusTage } from "../controller/lib/plan.js";

// Daten des Monatsberichts für Auftraggeber und Property Management. Gerendert wird er als Druckansicht im Frontend.

const AUSBLICK_MONATE = 6;
// Ab dieser Übereinstimmung („passt gut“) gilt ein Termin als „Bericht liegt vor, Zuordnung in Klärung“
const PASST_GUT = 0.5;

// Termine, für die ein noch nicht zugeordneter Bericht vorliegt
function termineInKlaerung(objektId) {
  const ids = new Set();
  for (const p of db.getProtokolle({ objektId, zuordnung: "pruefen" })) {
    try {
      for (const v of JSON.parse(p.vorschlaege || "[]")) if (v.score >= PASST_GUT) ids.add(v.termin_id);
    } catch {
      // unlesbare Vorschläge zählen nicht als Klärung
    }
  }
  return ids;
}

// Stand eines Termins in Worten des Berichts
export function nachweisStand(termin, heute, inKlaerung = new Set()) {
  if (termin.status === "nachgewiesen") {
    return (termin.nachgewiesen_am || "") <= termin.faellig_am ? "fristgerecht" : "verspaetet";
  }
  if (inKlaerung.has(termin.id)) return "klaerung";
  return termin.faellig_am < heute ? "fehlt" : "offen";
}

export function monatsbericht(objektId, monat) {
  const heute = heuteIso();
  const objekt = db.getObjektById(objektId);
  const alle = db.getTermineByObjekt(objektId);
  const maengel = db.getMaengel({ objektId });
  const inKlaerung = termineInKlaerung(objektId);
  const ende = monatsende(`${monat}-01`);
  const laeuft = ende >= heute;

  const zeile = (t) => ({
    id: t.id,
    anlage: t.anlage,
    art: t.art,
    leistung: t.leistung,
    faellig_am: t.faellig_am,
    nachgewiesen_am: t.nachgewiesen_am,
    protokoll_id: t.protokoll_id,
    stand: nachweisStand(t, heute, inKlaerung),
    maengel: t.protokoll_id ? maengel.filter((m) => m.protokoll_id === t.protokoll_id).length : 0,
  });
  const termine = alle.filter((t) => t.faellig_am.startsWith(monat)).map(zeile);
  // Was aus früheren Monaten noch offen ist, gehört in den Bericht: es drückt die Nachweisquote
  const rueckstand = alle.filter((t) => t.status === "offen" && t.faellig_am < `${monat}-01`).map(zeile);

  // Ausblick ab dem Folgemonat: alle SV-Prüfungen und was noch nicht beauftragt ist
  const ab = laeuft ? plusTage(ende, 1) : heute;
  const ausblickBis = plusMonate(ab, AUSBLICK_MONATE);
  const ausblick = alle
    .filter((t) => t.status === "offen" && t.faellig_am >= ab && t.faellig_am <= ausblickBis && (t.art === "sv_pruefung" || !istVergeben(t)))
    .map((t) => ({ id: t.id, anlage: t.anlage, art: t.art, faellig_am: t.faellig_am, firma: t.nachunternehmer_firma || t.kostenstelle || null }));

  return {
    objekt: { name: objekt.name, adresse: objekt.adresse, auftraggeber: objekt.auftraggeber, objektleitung: objekt.objektleitung_name },
    niederlassung: niederlassungName(objekt.einheit_id),
    monat,
    laeuft,
    stichtag: laeuft ? heute : ende,
    quote: laeuft ? quoteHeute(alle, heute) : quoteVor(alle, plusTage(ende, 1)),
    termine,
    rueckstand,
    maengel: maengel
      .filter((m) => !istAbgeschlossen(m.status))
      .map((m) => ({ id: m.id, nummer: m.nummer, beschreibung: m.beschreibung, anlage: m.anlage, status: m.status, frist: m.frist })),
    ausblick,
    ausblickBis,
    monate: monateSeit(objekt.plan_start, heute),
    stand: heute,
  };
}

function niederlassungName(einheitId) {
  const einheiten = db.getAlleEinheiten();
  let e = einheiten.find((x) => x.id === einheitId);
  while (e && e.typ !== "niederlassung") e = einheiten.find((x) => x.id === e.parent_id);
  return e?.name || null;
}

// Wählbare Monate: vom Planstart bis heute, der neueste zuerst
function monateSeit(planStart, heute) {
  const monate = [];
  for (let m = `${heute.slice(0, 7)}-01`; m >= `${planStart.slice(0, 7)}-01`; m = plusMonate(m, -1)) monate.push(m.slice(0, 7));
  return monate.length ? monate : [heute.slice(0, 7)];
}
