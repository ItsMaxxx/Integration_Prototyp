"use strict";

import { styleText } from "node:util";
import * as db from "./database.js";
import { hashPasswort } from "./authModel.js";

// Die Bereichsleitung legt Konten für Objektleitungen an und weist ihnen ein Objekt zu. Regel: eine Objektleitung, ein Objekt.

const fehler = (status, message) => ({ success: false, status, message });

// Sichtbar sind die der eigenen Objekte und alle, die noch kein Objekt haben
export const liste = (objektIds) =>
  db
    .getObjektleitungen()
    .filter((l) => l.objekt_id === null || objektIds.includes(l.objekt_id))
    .map((l) => ({ id: l.id, name: l.name, email: l.email, objektId: l.objekt_id, objekt: l.objekt_name }));

export function anlegen({ name, email, passwort } = {}) {
  const adresse = String(email || "").trim().toLowerCase();
  if (!String(name || "").trim()) return fehler(400, "Name der Objektleitung fehlt.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) return fehler(400, "Bitte eine gültige E-Mail-Adresse angeben.");
  if (String(passwort || "").length < 8) return fehler(400, "Das Startpasswort braucht mindestens 8 Zeichen.");
  if (db.getBenutzerByEmail(adresse)) return fehler(409, "Für diese E-Mail-Adresse gibt es schon ein Konto.");
  const id = db.transaction(() => {
    const neu = db.insertBenutzer({ email: adresse, passwortHash: hashPasswort(passwort), name: String(name).trim().slice(0, 120) });
    db.insertRolle({ benutzerId: neu, rolle: "objektleitung" });
    return neu;
  });
  console.log(styleText("green", "Neue Objektleitung angelegt."));
  return { success: true, id };
}

// Darf diese Person das Objekt übernehmen? null = ja, sonst die Absage
export function pruefeZuweisung(benutzerId, objektId = null) {
  const eintraege = db.getObjektleitungen().filter((l) => l.id === benutzerId);
  if (eintraege.length === 0) return fehler(404, "Diese Objektleitung gibt es nicht.");
  if (eintraege.some((l) => l.objekt_id !== null && l.objekt_id !== objektId)) return fehler(409, `${eintraege[0].name} betreut schon ein anderes Objekt. Geben Sie es zuerst frei.`);
  return null;
}

// benutzerId null = Objekt ohne Objektleitung; die Person ist danach frei
export function zuweisen(objektId, benutzerId) {
  const absage = benutzerId === null ? null : pruefeZuweisung(benutzerId, objektId);
  if (absage) return absage;
  db.setObjektleitung(objektId, benutzerId);
  return { success: true };
}
