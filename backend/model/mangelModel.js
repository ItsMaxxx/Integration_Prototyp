"use strict";

import { styleText } from "node:util";
import * as db from "./database.js";
import { brauchtFreigabe, pruefeWechsel, KATEGORIEN } from "../controller/lib/mangelStatus.js";
import { heuteIso } from "../controller/lib/plan.js";
import { istLeitung, ziele } from "./zugriffModel.js";

const grenzeFuer = (mangel) => ziele(db.getObjektById(mangel.objekt_id).einheit_id).freigabeGrenzeEur;

// Wer im Bereich des Objekts freigibt (null = keine Bereichsleitung hinterlegt)
function bereichsleitungFuer(mangel) {
  const einheitId = db.getObjektById(mangel.objekt_id).einheit_id;
  const l = db.getBereichsleitungen().find((b) => b.einheit_id === einheitId);
  return l ? { name: l.name, email: l.email } : null;
}

// Angaben für die Oberfläche: Freigabegrenze, ob das Angebot noch auf die Leitung wartet und wer freigibt
export function mitFreigabe(mangel) {
  const grenze = grenzeFuer(mangel);
  const wartet = brauchtFreigabe(mangel, grenze);
  return { ...mangel, freigabe_grenze_eur: grenze, wartet_auf_leitung: wartet, bereichsleitung: wartet ? bereichsleitungFuer(mangel) : null };
}

export const detail = (id) => ({ ...mitFreigabe(db.getMangelById(id)), historie: db.getMangelHistorie(id) });

// Status weiter- oder zurücksetzen, nur entlang der Kette
export function wechsleStatus(id, status, benutzer) {
  const mangel = db.getMangelById(id);
  const pruefung = pruefeWechsel(mangel, status, grenzeFuer(mangel));
  if (!pruefung.erlaubt) return { success: false, message: pruefung.message };
  db.transaction(() => {
    // Geht der Mangel vor die Freigabe zurück, muss ein neues Angebot auch neu freigegeben werden
    const freigabeVerfaellt = ["gemeldet", "angebot"].includes(status);
    db.updateMangel(id, { ...mangel, status, ...(freigabeVerfaellt ? { freigegeben_am: null, freigegeben_von: null } : {}) });
    db.insertMangelHistorie(id, { status, benutzerId: benutzer.id, notiz: pruefung.notiz });
  });
  return { success: true, mangel: detail(id) };
}

const istDatum = (wert) =>
  typeof wert === "string" && /^\d{4}-\d{2}-\d{2}$/.test(wert) && new Date(`${wert}T00:00:00Z`).toISOString().slice(0, 10) === wert;
const euro = (betrag) => (betrag === null || betrag === undefined ? "ohne Betrag" : `${Number(betrag).toLocaleString("de-DE")} €`);

// Verantwortliche Person, Frist, Einstufung und Angebotssumme pflegen
export function aendere(id, eingabe, benutzer) {
  const mangel = db.getMangelById(id);
  const neu = { ...mangel };
  if (eingabe.verantwortlich !== undefined) neu.verantwortlich = String(eingabe.verantwortlich || "").trim().slice(0, 120) || null;
  if (eingabe.frist !== undefined) {
    if (eingabe.frist && !istDatum(eingabe.frist)) return { success: false, message: "Bitte ein gültiges Datum als Frist angeben." };
    neu.frist = eingabe.frist || null;
  }
  if (eingabe.kategorie !== undefined) {
    if (eingabe.kategorie && !KATEGORIEN.includes(eingabe.kategorie)) return { success: false, message: "Diese Einstufung gibt es nicht." };
    neu.kategorie = eingabe.kategorie || null;
  }
  if (eingabe.angebotEur !== undefined) {
    const betrag = eingabe.angebotEur === null || eingabe.angebotEur === "" ? null : Number(eingabe.angebotEur);
    if (betrag !== null && !(Number.isFinite(betrag) && betrag >= 0 && betrag <= 100_000_000)) {
      return { success: false, message: "Die Angebotssumme muss eine Zahl zwischen 0 und 100 Mio. € sein." };
    }
    if (betrag !== mangel.angebot_eur) {
      if (!["gemeldet", "angebot", "freigabe"].includes(mangel.status)) {
        return { success: false, message: "Nach der Beauftragung lässt sich die Angebotssumme nicht mehr ändern." };
      }
      if (betrag === null && mangel.status === "freigabe") return { success: false, message: "Zur Freigabe gehört eine Angebotssumme." };
      neu.angebot_eur = betrag;
      // Eine erteilte Freigabe gilt nur für den freigegebenen Betrag
      neu.freigegeben_am = null;
      neu.freigegeben_von = null;
    }
  }
  db.transaction(() => {
    db.updateMangel(id, neu);
    // Jede Änderung der Summe steht im Verlauf, damit nachvollziehbar bleibt, warum ein Angebot unter der Grenze liegt
    if (neu.angebot_eur !== mangel.angebot_eur) {
      const aufgehoben = mangel.freigegeben_am && !neu.freigegeben_am ? ", Freigabe aufgehoben" : "";
      const notiz = `Angebotssumme ${euro(mangel.angebot_eur)} → ${euro(neu.angebot_eur)}${aufgehoben}`;
      db.insertMangelHistorie(id, { status: mangel.status, benutzerId: benutzer.id, notiz });
    }
  });
  return { success: true, mangel: detail(id) };
}

// Angebot über der Freigabegrenze freigeben; das darf nur die Leitung
export function gibFrei(id, benutzer) {
  if (!istLeitung(benutzer)) return { success: false, status: 403, message: "Angebote über der Freigabegrenze gibt die Bereichsleitung frei." };
  const mangel = db.getMangelById(id);
  if (!brauchtFreigabe(mangel, grenzeFuer(mangel))) return { success: false, message: "Für diesen Mangel ist keine Freigabe offen." };
  db.transaction(() => {
    db.updateMangel(id, { ...mangel, freigegeben_am: heuteIso(), freigegeben_von: benutzer.id });
    db.insertMangelHistorie(id, {
      status: "freigabe",
      benutzerId: benutzer.id,
      notiz: `Angebot über ${mangel.angebot_eur.toLocaleString("de-DE")} € freigegeben`,
    });
  });
  console.log(styleText("green", `Mangel ${mangel.nummer}: Angebot freigegeben.`));
  return { success: true, message: "Freigegeben. Die Objektleitung kann jetzt beauftragen.", mangel: detail(id) };
}
