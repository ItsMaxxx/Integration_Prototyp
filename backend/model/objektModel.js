"use strict";

import crypto from "crypto";
import { styleText } from "node:util";
import * as db from "./database.js";
import { mitAmpel, kennzahlen, vorschau, isoDatum, VORWARNUNG_STANDARD_MONATE } from "../controller/lib/plan.js";
import { eindeutigerSlug } from "../controller/lib/slug.js";
import { objektPfad } from "./adresseModel.js";

function zaehlerMap() {
  return new Map(db.getZaehlerJeObjekt().map((z) => [z.objekt_id, z]));
}

export function listeMitKennzahlen(vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  const termine = db.getAlleTermine();
  const einheiten = db.getAlleEinheiten();
  const zaehler = zaehlerMap();
  return db.getAlleObjekte().map((objekt) => {
    const eigene = termine.filter((t) => t.objekt_id === objekt.id);
    return {
      ...objekt,
      pfad: objektPfad(objekt, einheiten),
      zaehler: zaehler.get(objekt.id),
      kennzahlen: kennzahlen(eigene, undefined, vorwarnungMonate),
    };
  });
}

export function detail(objektId, vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  const objekt = db.getObjektById(objektId);
  if (!objekt) return null;
  const termine = mitAmpel(db.getTermineByObjekt(objektId), undefined, vorwarnungMonate);
  return {
    ...objekt,
    pfad: objektPfad(objekt),
    zaehler: zaehlerMap().get(objekt.id),
    kennzahlen: kennzahlen(termine, undefined, vorwarnungMonate),
    anlagen: db.getAnlagenByObjekt(objektId),
    positionen: db.getPositionenByObjekt(objektId),
    termine,
    lvDokumente: db.getLvDokumenteByObjekt(objektId),
  };
}

// Alle Termine mit Ampel, für ein Objekt oder alle Objekte (Übersicht, Termine-Modul)
export function termineFuer({ objektId = null, vorwarnungMonate = VORWARNUNG_STANDARD_MONATE } = {}) {
  return mitAmpel(objektId ? db.getTermineByObjekt(objektId) : db.getAlleTermine(), undefined, vorwarnungMonate);
}

// Anstehende Wartungen und SV-Prüfungen der nächsten Monate, für ein Objekt oder alle Objekte
export function vorschauFuer({ objektId = null, monate = 6, vorwarnungMonate = VORWARNUNG_STANDARD_MONATE } = {}) {
  const termine = objektId ? db.getTermineByObjekt(objektId) : db.getAlleTermine();
  return vorschau(termine, monate, undefined, vorwarnungMonate);
}

export function anlegen({ name, adresse, auftraggeber, planStart, einheitId, slug }) {
  try {
    if (!name || !String(name).trim()) return { success: false, message: "Objektname fehlt." };
    const start = planStart && /^\d{4}-\d{2}-\d{2}$/.test(planStart) ? planStart : ersterDesMonats();
    // Ohne Angabe hängt das Objekt am ersten Bereich, damit es eine Adresse hat (Auswahl folgt mit den Rollen)
    const bereich = Number(einheitId) || db.getErsterBereich()?.id || null;
    const id = db.insertObjekt({
      einheitId: bereich,
      name: String(name).trim(),
      slug: eindeutigerSlug(slug || name, db.getObjektSlugs(bereich)),
      adresse: adresse || null,
      auftraggeber: auftraggeber || null,
      planStart: start,
      portalToken: crypto.randomBytes(16).toString("hex"),
    });
    return { success: true, id, pfad: objektPfad(db.getObjektById(id)) };
  } catch (err) {
    console.error(styleText("red", "Fehler in objektModel.anlegen: " + err.message));
    return { success: false, message: "Objekt konnte nicht angelegt werden." };
  }
}

function ersterDesMonats() {
  const d = new Date();
  return isoDatum(new Date(d.getFullYear(), d.getMonth(), 1));
}
