"use strict";

import * as db from "./database.js";
import { ZIELE_STANDARD } from "../controller/lib/kennzahlen.js";

// Wer sieht was? Einzige Stelle für Sichtbarkeit je Rolle. benutzer = req.session.user mit der aktiven Rolle.

// Alle Einheiten unterhalb (inklusive) einer Einheit
export function teilbaum(einheitId, einheiten = db.getAlleEinheiten()) {
  const ids = [einheitId];
  for (let i = 0; i < ids.length; i++) {
    for (const e of einheiten) if (e.parent_id === ids[i]) ids.push(e.id);
  }
  return ids;
}

// Einheiten, deren Cockpit die Person öffnen darf (Objektleitungen: keine)
export function sichtbareEinheiten(benutzer) {
  const einheiten = db.getAlleEinheiten();
  if (benutzer.rolle === "admin") return einheiten.map((e) => e.id);
  if (!["niederlassungsleitung", "bereichsleitung"].includes(benutzer.rolle) || !benutzer.einheitId) return [];
  return teilbaum(benutzer.einheitId, einheiten);
}

export function sichtbareObjekte(benutzer) {
  const objekte = db.getAlleObjekte();
  if (benutzer.rolle === "admin") return objekte.map((o) => o.id);
  if (benutzer.rolle === "objektleitung") return objekte.filter((o) => o.objektleitung_id === benutzer.id).map((o) => o.id);
  const einheiten = sichtbareEinheiten(benutzer);
  return objekte.filter((o) => einheiten.includes(o.einheit_id)).map((o) => o.id);
}

// Objekte unterhalb einer Einheit
export function objekteUnter(einheitId) {
  const ids = teilbaum(einheitId);
  return db.getAlleObjekte().filter((o) => ids.includes(o.einheit_id)).map((o) => o.id);
}

// Zu welchem Objekt gehört ein Datensatz? undefined = gibt es nicht
const OBJEKT_VON = {
  objekt: (id) => db.getObjektById(id)?.id,
  anlage: (id) => db.getAnlageById(id)?.objekt_id,
  position: (id) => db.getPositionById(id)?.objekt_id,
  termin: (id) => db.getTerminById(id)?.objekt_id,
  protokoll: (id) => db.getProtokollById(id)?.objekt_id,
  anhang: (id) => db.getAnhangById(id)?.objekt_id,
  mangel: (id) => db.getMangelById(id)?.objekt_id,
};
export const objektVon = (typ, id) => OBJEKT_VON[typ](id);

// Ziele und Grenzen einer Einheit; fehlt ein Wert, gilt der der übergeordneten Einheit, zuletzt der Standard
export function ziele(einheitId, einheiten = db.getAlleEinheiten()) {
  const ergebnis = { zielQuote: null, freigabeGrenzeEur: null, eingreifenUnter: null, prueffallTage: null };
  let e = einheiten.find((x) => x.id === einheitId);
  while (e) {
    ergebnis.zielQuote ??= e.ziel_quote;
    ergebnis.freigabeGrenzeEur ??= e.freigabe_grenze_eur;
    ergebnis.eingreifenUnter ??= e.eingreifen_unter;
    ergebnis.prueffallTage ??= e.prueffall_tage;
    e = einheiten.find((x) => x.id === e.parent_id);
  }
  return Object.fromEntries(Object.entries(ergebnis).map(([k, v]) => [k, v ?? ZIELE_STANDARD[k]]));
}

export const istLeitung = (benutzer) => ["niederlassungsleitung", "bereichsleitung", "admin"].includes(benutzer.rolle);
