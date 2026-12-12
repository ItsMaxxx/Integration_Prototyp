"use strict";

import crypto from "crypto";
import { styleText } from "node:util";
import * as db from "./database.js";
import { mitAmpel, kennzahlen, vorschau, isoDatum, VORWARNUNG_STANDARD_MONATE } from "../controller/lib/plan.js";
import { eindeutigerSlug } from "../controller/lib/slug.js";
import { objektPfad } from "./adresseModel.js";
import { sichtbareEinheiten, sichtbareObjekte } from "./zugriffModel.js";

function zaehlerMap(objektIds) {
  return new Map(db.getZaehlerJeObjekt(objektIds).map((z) => [z.objekt_id, z]));
}

// objektIds: die für die Person sichtbaren Objekte (siehe middleware/zugriff.js)
export function listeMitKennzahlen(objektIds, vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  const termine = db.getAlleTermine(objektIds);
  const einheiten = db.getAlleEinheiten();
  const zaehler = zaehlerMap(objektIds);
  return db.getAlleObjekte(objektIds).map((objekt) => {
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
    zaehler: zaehlerMap([objekt.id]).get(objekt.id),
    kennzahlen: kennzahlen(termine, undefined, vorwarnungMonate),
    anlagen: db.getAnlagenByObjekt(objektId),
    positionen: db.getPositionenByObjekt(objektId),
    termine,
    lvDokumente: db.getLvDokumenteByObjekt(objektId),
  };
}

// Alle Termine mit Ampel (Übersicht, Termine-Modul)
export function termineFuer({ objektIds, vorwarnungMonate = VORWARNUNG_STANDARD_MONATE }) {
  return mitAmpel(db.getAlleTermine(objektIds), undefined, vorwarnungMonate);
}

// Anstehende Wartungen und SV-Prüfungen der nächsten Monate
export function vorschauFuer({ objektIds, monate = 6, vorwarnungMonate = VORWARNUNG_STANDARD_MONATE }) {
  return vorschau(db.getAlleTermine(objektIds), monate, undefined, vorwarnungMonate);
}

// benutzer legt das Objekt an: eine Objektleitung wird dort eingetragen, eine Bereichsleitung legt es in ihrem Bereich an
export function anlegen({ name, adresse, auftraggeber, planStart, einheitId, slug }, benutzer) {
  try {
    if (!name || !String(name).trim()) return { success: false, message: "Objektname fehlt." };
    const start = planStart && /^\d{4}-\d{2}-\d{2}$/.test(planStart) ? planStart : ersterDesMonats();
    const bereich = bereichFuer(Number(einheitId) || null, benutzer);
    if (!bereich) return { success: false, message: "Für diesen Bereich haben Sie keinen Zugriff." };
    const id = db.insertObjekt({
      einheitId: bereich,
      objektleitungId: benutzer.rolle === "objektleitung" ? benutzer.id : null,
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

// Bereich eines neuen Objekts. Jedes Objekt braucht einen, sonst hätte es keine Adresse.
function bereichFuer(gewuenscht, benutzer) {
  const bereiche = db.getAlleEinheiten().filter((e) => e.typ === "bereich").map((e) => e.id);
  if (benutzer.rolle === "objektleitung") {
    // der Bereich ihrer bisherigen Objekte, sonst der erste
    const eigener = db.getAlleObjekte(sichtbareObjekte(benutzer))[0]?.einheit_id;
    return eigener || db.getErsterBereich()?.id || null;
  }
  const erlaubt = sichtbareEinheiten(benutzer).filter((id) => bereiche.includes(id));
  return gewuenscht ? erlaubt.find((id) => id === gewuenscht) || null : erlaubt[0] || null;
}

function ersterDesMonats() {
  const d = new Date();
  return isoDatum(new Date(d.getFullYear(), d.getMonth(), 1));
}
