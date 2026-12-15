"use strict";

import * as db from "./database.js";
import { istAbgeschlossen } from "../controller/lib/mangelStatus.js";
import { quoteHeute, quoteVor } from "../controller/lib/kennzahlen.js";
import { HORIZONT_MONATE, heuteIso, istVergeben, monatsende, plusMonate, plusTage } from "../controller/lib/plan.js";
import { monateZwischen, zeitraeumeZwischen, zeitraum } from "../controller/lib/zeitraum.js";
import { objekteUnter } from "./zugriffModel.js";

// Daten der Berichte für Auftraggeber und Property Management. Gerendert werden sie als Druckansicht im Frontend.
//   rueckblick   was war im Monat, Quartal oder Jahr fällig, und ist es nachgewiesen?
//   ausblick     welche Wartungen und SV-Prüfungen stehen in einem Zeitraum an?
// Beide gibt es für ein Objekt (mit jedem Termin) und für eine Einheit, also Bereich oder Niederlassung. Dort stehen Summen
// je Objekt (Bereich) bzw. je Bereich (Niederlassung) und einzeln nur, was die Leitung angeht: SV-Prüfungen, offene
// Vergaben und erhebliche Mängel.

const AUSBLICK_MONATE = 6;
// Ab dieser Übereinstimmung („passt gut“) gilt ein Termin als „Bericht liegt vor, Zuordnung in Klärung“
const PASST_GUT = 0.5;

// Termine, für die ein noch nicht zugeordneter Bericht vorliegt
function termineInKlaerung(objektIds) {
  const ids = new Set();
  for (const p of db.getProtokolle({ objektIds, zuordnung: "pruefen" })) {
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

const FEHLER = (message) => ({ success: false, message });

// einheit gesetzt = Bericht über alle ihre Objekte
const kopf = (objekte, einheit) =>
  einheit
    ? { einheit: { name: einheit.name, typ: einheit.typ, objekte: objekte.length }, niederlassung: einheit.typ === "bereich" ? niederlassungName(einheit.id) : null }
    : {
        objekt: { name: objekte[0].name, adresse: objekte[0].adresse, auftraggeber: objekte[0].auftraggeber, objektleitung: objekte[0].objektleitung_name },
        niederlassung: niederlassungName(objekte[0].einheit_id),
      };

// Zeilen der Summentabelle einer Einheit: beim Bereich die Objekte, bei der Niederlassung die Bereiche.
// Ergebnis: [{ name, ids }], ids = Objekte der Zeile
function gruppen(objekte, einheit) {
  if (einheit.typ !== "niederlassung") return objekte.map((o) => ({ name: o.name, ids: [o.id] }));
  const sichtbar = new Set(objekte.map((o) => o.id));
  return db
    .getAlleEinheiten()
    .filter((e) => e.parent_id === einheit.id && e.typ === "bereich")
    .map((b) => ({ name: b.name, ids: objekteUnter(b.id).filter((id) => sichtbar.has(id)) }));
}

const fruehester = (daten) => daten.reduce((a, b) => (b < a ? b : a));
const erheblich = (m) => m.kategorie === "erheblicher Mangel";

// Wann wurde der Mangel abgeschlossen? null = noch offen
const abgeschlossenAm = (m) =>
  istAbgeschlossen(m.status) ? db.getMangelHistorie(m.id).find((h) => istAbgeschlossen(h.status))?.am.slice(0, 10) || m.erstellt_am.slice(0, 10) : null;

const istNachgewiesen = (zeile) => ["fristgerecht", "verspaetet"].includes(zeile.stand);

// Summen einer Gruppe von Terminen für die Tabellen „je Monat“ und „je Gewerk“
const summen = (zeilen) => ({
  termine: zeilen.length,
  nachgewiesen: zeilen.filter(istNachgewiesen).length,
  verspaetet: zeilen.filter((z) => z.stand === "verspaetet").length,
  offen: zeilen.filter((z) => ["fehlt", "klaerung"].includes(z.stand)).length,
});

// objektIds: ein Objekt oder alle der Einheit. schluessel: "2026-11", "2026-q4" oder "2026"; ohne Angabe der letzte volle Monat
export function rueckblick(objektIds, schluessel, einheit = null) {
  const heute = heuteIso();
  const objekte = db.getAlleObjekte(objektIds);
  if (objekte.length === 0) return FEHLER("Hier gibt es noch kein Objekt.");
  const planStart = fruehester(objekte.map((o) => o.plan_start));
  const start = planStart < heute ? planStart : heute;
  const aufsteigend = zeitraeumeZwischen(start, heute);
  // der neueste Zeitraum zuerst; an zweiter Stelle steht damit der letzte abgeschlossene
  const zeitraeume = Object.fromEntries(Object.entries(aufsteigend).map(([art, liste]) => [art, liste.toReversed()]));
  const z = zeitraum(schluessel || zeitraeume.monat[1] || zeitraeume.monat[0]);
  if (!z) return FEHLER("Zeitraum als 2026-11, 2026-q4 oder 2026 angeben.");
  if (z.von > heute) return FEHLER("Dieser Zeitraum liegt in der Zukunft. Dafür gibt es den Ausblick.");

  const alle = db.getAlleTermine(objektIds);
  const maengel = db.getMaengel({ objektIds });
  const inKlaerung = termineInKlaerung(objektIds);
  const laeuft = z.bis >= heute;
  const quoteAm = (termine, ende) => (ende >= heute ? quoteHeute(termine, heute) : quoteVor(termine, plusTage(ende, 1)));
  const stichtag = laeuft ? heute : z.bis;

  const zeile = (t) => ({
    id: t.id,
    objektId: t.objekt_id,
    objekt: t.objekt_name,
    anlage: t.anlage,
    gewerk: t.gewerk || "ohne Gewerk",
    art: t.art,
    leistung: t.leistung,
    faellig_am: t.faellig_am,
    nachgewiesen_am: t.nachgewiesen_am,
    stand: nachweisStand(t, heute, inKlaerung),
    maengel: t.protokoll_id ? maengel.filter((m) => m.protokoll_id === t.protokoll_id).length : 0,
  });
  const termine = alle.filter((t) => t.faellig_am >= z.von && t.faellig_am <= z.bis).map(zeile);
  // Was von früher noch offen ist, gehört in den Bericht: es drückt die Nachweisquote
  const rueckstand = alle.filter((t) => t.status === "offen" && t.faellig_am < z.von).map(zeile);

  // Quartal und Jahr zusätzlich in Summen, sonst ginge der Überblick in der Terminliste unter
  const jeMonat =
    z.art === "monat"
      ? []
      : monateZwischen(z.von > start ? z.von : start, stichtag).map((monat) => {
          const ende = monatsende(`${monat}-01`);
          return {
            monat,
            ...summen(termine.filter((t) => t.faellig_am.startsWith(monat))),
            quote: quoteAm(alle, ende),
          };
        });
  const jeGewerk =
    z.art === "monat" && !einheit
      ? []
      : [...new Set(termine.map((t) => t.gewerk))].sort((a, b) => a.localeCompare(b, "de")).map((gewerk) => ({ gewerk, ...summen(termine.filter((t) => t.gewerk === gewerk)) }));

  const gemeldet = maengel.filter((m) => m.erstellt_am.slice(0, 10) <= stichtag).map((m) => ({ ...m, abgeschlossen_am: abgeschlossenAm(m) }));

  const offeneMaengel = gemeldet.filter((m) => !m.abgeschlossen_am || m.abgeschlossen_am > stichtag);
  const jeGruppe = !einheit
    ? []
    : gruppen(objekte, einheit).map((g) => {
        const eigene = (liste) => liste.filter((x) => g.ids.includes(x.objektId ?? x.objekt_id));
        return { name: g.name, objekte: g.ids.length, ...summen(eigene(termine)), quote: quoteAm(eigene(alle), z.bis), maengelOffen: eigene(offeneMaengel).length };
      });
  // Auf Ebene der Einheit einzeln nur überfällige SV-Prüfungen, auch die von früher
  const svOffen = [...rueckstand, ...termine].filter((t) => t.art === "sv_pruefung" && ["fehlt", "klaerung"].includes(t.stand));

  // Ausblick ab dem Folgemonat: alle SV-Prüfungen und was noch nicht beauftragt ist
  const ab = laeuft ? plusTage(z.bis, 1) : heute;
  const ausblickBis = plusMonate(ab, AUSBLICK_MONATE);
  const kommend = alle
    .filter((t) => t.status === "offen" && t.faellig_am >= ab && t.faellig_am <= ausblickBis && (t.art === "sv_pruefung" || !istVergeben(t)))
    .map(ausblickZeile);

  return {
    success: true,
    bericht: {
      ...kopf(objekte, einheit),
      zeitraum: z,
      zeitraeume,
      laeuft,
      // Der Wartungsplan beginnt erst im Zeitraum, der Bericht deckt ihn also nicht ganz ab
      datenAb: planStart > z.von && planStart <= z.bis ? planStart : null,
      stichtag,
      quote: quoteAm(alle, z.bis),
      zahlen: { ...summen(termine), maengelOffen: offeneMaengel.length },
      jeMonat,
      jeGewerk,
      // Summen je Objekt (Bereich) bzw. je Bereich (Niederlassung)
      jeObjekt: einheit?.typ === "niederlassung" ? [] : jeGruppe,
      jeBereich: einheit?.typ === "niederlassung" ? jeGruppe : [],
      termine: einheit ? [] : termine,
      rueckstand: einheit ? [] : rueckstand,
      svOffen: einheit ? svOffen : [],
      // bis zum Stichtag gemeldet und nicht schon vor dem Zeitraum erledigt; bei einer Einheit nur die erheblichen
      maengel: gemeldet
        .filter((m) => (!m.abgeschlossen_am || m.abgeschlossen_am >= z.von) && (!einheit || erheblich(m)))
        .map((m) => ({ id: m.id, objekt: m.objekt_name, nummer: m.nummer, beschreibung: m.beschreibung, anlage: m.anlage, status: m.status, frist: m.frist, abgeschlossen_am: m.abgeschlossen_am })),
      ausblick: einheit ? [] : kommend,
      ausblickBis,
      stand: heute,
    },
  };
}

const ausblickZeile = (t) => ({
  id: t.id,
  objektId: t.objekt_id,
  objekt: t.objekt_name,
  anlage: t.anlage,
  art: t.art,
  leistung: t.leistung,
  faellig_am: t.faellig_am,
  firma: t.nachunternehmer_firma || t.kostenstelle || null,
});

const planzahlen = (termine) => ({
  termine: termine.length,
  svPruefungen: termine.filter((t) => t.art === "sv_pruefung").length,
  wartungen: termine.filter((t) => t.art !== "sv_pruefung").length,
  nichtBeauftragt: termine.filter((t) => !t.firma).length,
});

// schluessel wie beim Rückblick; ohne Angabe das nächste Quartal
export function ausblick(objektIds, schluessel, einheit = null) {
  const heute = heuteIso();
  const objekte = db.getAlleObjekte(objektIds);
  if (objekte.length === 0) return FEHLER("Hier gibt es noch kein Objekt.");
  const geplantBis = monatsende(fruehester(objekte.map((o) => o.plan_start)), HORIZONT_MONATE - 1);
  const zeitraeume = zeitraeumeZwischen(heute, geplantBis > heute ? geplantBis : heute);
  const z = zeitraum(schluessel || zeitraeume.quartal[1] || zeitraeume.quartal[0]);
  if (!z) return FEHLER("Zeitraum als 2026-11, 2026-q4 oder 2026 angeben.");
  if (z.bis < heute) return FEHLER("Dieser Zeitraum ist vorbei. Dafür gibt es den Rückblick.");

  const offen = db.getAlleTermine(objektIds).filter((t) => t.status === "offen");
  const ab = z.von > heute ? z.von : heute;
  const termine = offen.filter((t) => t.faellig_am >= ab && t.faellig_am <= z.bis).map(ausblickZeile);
  const jeGruppe = !einheit
    ? []
    : gruppen(objekte, einheit).map((g) => ({ name: g.name, objekte: g.ids.length, ...planzahlen(termine.filter((t) => g.ids.includes(t.objektId))) }));
  return {
    success: true,
    bericht: {
      ...kopf(objekte, einheit),
      zeitraum: z,
      zeitraeume,
      ab,
      // weiter reicht der Terminplan nicht; null = der Zeitraum ist ganz abgedeckt
      geplantBis: geplantBis < z.bis ? geplantBis : null,
      zahlen: planzahlen(termine),
      jeObjekt: einheit?.typ === "niederlassung" ? [] : jeGruppe,
      jeBereich: einheit?.typ === "niederlassung" ? jeGruppe : [],
      ueberfaellig: offen.filter((t) => t.faellig_am < heute).length,
      termine: einheit ? termine.filter((t) => t.art === "sv_pruefung" || !t.firma) : termine,
      stand: heute,
    },
  };
}

function niederlassungName(einheitId) {
  const einheiten = db.getAlleEinheiten();
  let e = einheiten.find((x) => x.id === einheitId);
  while (e && e.typ !== "niederlassung") e = einheiten.find((x) => x.id === e.parent_id);
  return e?.name || null;
}
