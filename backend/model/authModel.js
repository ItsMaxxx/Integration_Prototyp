"use strict";

import crypto from "crypto";
import { styleText } from "node:util";
import * as db from "./database.js";

// Passwort-Hashing mit scrypt aus node:crypto (keine native Abhängigkeit wie bcrypt nötig)
export function hashPasswort(passwort) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(passwort, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function pruefePasswort(passwort, gespeichert) {
  const [salt, hash] = String(gespeichert).split(":");
  if (!salt || !hash) return false;
  const vergleich = crypto.scryptSync(passwort, salt, 64);
  return crypto.timingSafeEqual(vergleich, Buffer.from(hash, "hex"));
}

export function login(email, passwort) {
  try {
    if (!email || !passwort) return { success: false, message: "E-Mail und Passwort angeben." };
    const benutzer = db.getBenutzerByEmail(String(email).trim().toLowerCase());
    if (!benutzer || !pruefePasswort(passwort, benutzer.passwort_hash)) {
      return { success: false, message: "E-Mail oder Passwort falsch." };
    }
    const ansichten = db.getRollen(benutzer.id).map((r) => ({ id: r.id, rolle: r.rolle, einheitId: r.einheit_id, einheitName: r.einheit_name }));
    if (ansichten.length === 0) return { success: false, message: "Diesem Konto ist noch keine Rolle zugeordnet." };
    return { success: true, user: mitAnsicht({ id: benutzer.id, email: benutzer.email, name: benutzer.name, ansichten }, ansichten[0]) };
  } catch (err) {
    console.error(styleText("red", "Fehler in login: " + err.message));
    return { success: false, message: "Interner Fehler beim Login." };
  }
}

// „Ansicht als“: aktive Rolle der angemeldeten Person. Alle Zugriffsprüfungen rechnen mit dieser Rolle.
const mitAnsicht = (user, ansicht) => ({ ...user, ansichtId: ansicht.id, rolle: ansicht.rolle, einheitId: ansicht.einheitId });

export function wechsleAnsicht(user, ansichtId) {
  const ansicht = user.ansichten.find((a) => a.id === ansichtId);
  return ansicht ? mitAnsicht(user, ansicht) : null;
}

// Legt beim ersten Start den Demo-Benutzer aus der .env an. Seine Rollen vergibt seedDemoRollen,
// weil es die Ebenen erst nach den Demo-Daten gibt.
export function seedDemoBenutzer() {
  if (db.countBenutzer() > 0) return false;
  db.insertBenutzer({
    email: process.env.DEMO_EMAIL.trim().toLowerCase(),
    passwortHash: hashPasswort(process.env.DEMO_PASSWORT),
    name: "Martin Schneider",
  });
  console.log(styleText("green", `Demo-Benutzer ${process.env.DEMO_EMAIL} angelegt.`));
  return true;
}

// Der Demo-Benutzer bekommt alle drei Rollen und wechselt über „Ansicht als“; nach der Anmeldung ist er Objektleitung.
// Objekte ohne Objektleitung werden ihm zugeordnet.
export function seedDemoRollen() {
  const benutzer = db.getAlleBenutzer()[0];
  if (!benutzer || db.getRollen(benutzer.id).length > 0) return false;
  const einheiten = db.getAlleEinheiten();
  const niederlassung = einheiten.find((e) => e.typ === "niederlassung");
  const bereich = db.getErsterBereich();
  db.insertRolle({ benutzerId: benutzer.id, rolle: "objektleitung" });
  if (bereich) db.insertRolle({ benutzerId: benutzer.id, rolle: "bereichsleitung", einheitId: bereich.id });
  if (niederlassung) db.insertRolle({ benutzerId: benutzer.id, rolle: "niederlassungsleitung", einheitId: niederlassung.id });
  for (const o of db.getAlleObjekte()) if (!o.objektleitung_id) db.setObjektleitung(o.id, benutzer.id);
  return true;
}
