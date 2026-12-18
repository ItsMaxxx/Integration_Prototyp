"use strict";

import crypto from "crypto";
import { styleText } from "node:util";
import * as db from "./database.js";
import { HAUPTKONTEN } from "../scripts/demo-daten.js";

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

// Für unbekannte E-Mail-Adressen wird gegen diesen Wert geprüft, damit die Antwort gleich lange dauert. Sonst verriete
// die Antwortzeit, welche Adressen ein Konto haben.
const ATTRAPPE = hashPasswort(crypto.randomUUID());

// rolle: die Rolle der Oberfläche (lib/oberflaeche.js). Ein Konto ohne diese Rolle kommt dort nicht hinein.
export function login(email, passwort, rolle) {
  try {
    if (typeof email !== "string" || typeof passwort !== "string" || !email || !passwort) {
      return { success: false, message: "E-Mail und Passwort angeben." };
    }
    const benutzer = db.getBenutzerByEmail(email.trim().toLowerCase().slice(0, 200));
    const passt = pruefePasswort(passwort.slice(0, 200), benutzer?.passwort_hash ?? ATTRAPPE);
    if (!benutzer || !passt) {
      return { success: false, message: "E-Mail oder Passwort falsch." };
    }
    const passend = db.getRollen(benutzer.id).find((r) => r.rolle === rolle);
    if (!passend) return { success: false, message: "Dieses Konto gehört zu einer anderen Ebene. Bitte melden Sie sich über die Adresse Ihrer Ebene an." };
    return { success: true, user: { id: benutzer.id, email: benutzer.email, name: benutzer.name, rolle, einheitId: passend.einheit_id } };
  } catch (err) {
    console.error(styleText("red", "Fehler in login: " + err.message));
    return { success: false, message: "Interner Fehler beim Login." };
  }
}

// Legt beim ersten Start das Hauptkonto der Objektleitung an (demo-daten.js). Die Rollen und die beiden Konten der Leitung folgen
// in seedDemoRollen, weil es die Ebenen erst nach den Demo-Daten gibt.
export function seedDemoBenutzer() {
  if (db.countBenutzer() > 0) return false;
  const { name, email, passwort } = HAUPTKONTEN.objektleitung;
  db.insertBenutzer({ email, passwortHash: hashPasswort(passwort), name });
  console.log(styleText("green", `Demo-Benutzer ${email} angelegt.`));
  return true;
}

// Je Ebene ein Hauptkonto mit genau einer Rolle und eigenem Passwort.
// Das Objekt ohne Objektleitung wird der Demo-Objektleitung zugeordnet.
export function seedDemoRollen() {
  const benutzer = db.getAlleBenutzer()[0];
  if (!benutzer || db.getRollen(benutzer.id).length > 0) return false;
  db.insertRolle({ benutzerId: benutzer.id, rolle: "objektleitung" });
  for (const o of db.getAlleObjekte()) if (!o.objektleitung_id) db.setObjektleitung(o.id, benutzer.id);

  const leitungen = [
    { rolle: "bereichsleitung", einheit: db.getErsterBereich(), ...HAUPTKONTEN.bereichsleitung },
    { rolle: "niederlassungsleitung", einheit: db.getAlleEinheiten().find((e) => e.typ === "niederlassung"), ...HAUPTKONTEN.niederlassungsleitung },
  ];
  for (const { rolle, einheit, name, email, passwort } of leitungen) {
    if (!einheit) continue;
    const id = db.insertBenutzer({ email, passwortHash: hashPasswort(passwort), name });
    db.insertRolle({ benutzerId: id, rolle, einheitId: einheit.id });
  }
  return true;
}
