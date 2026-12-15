"use strict";

import crypto from "node:crypto";
import * as db from "./database.js";
import { darfZuweisen } from "./nachunternehmerModel.js";

// Zugangscodes der Upload-Seite: Jede Firma bekommt je Objekt einen eigenen Code. Der Link allein reicht nicht mehr;
// ein Bericht trägt den Namen der Firma, deren Code geprüft wurde, nicht eine freie Angabe. Gespeichert sind nur Salz
// und scrypt-Hash, der Code wird beim Erzeugen genau einmal angezeigt.

// Der Code gilt wie ein Passwort Zeichen für Zeichen: Groß- und Kleinschreibung und Sonderzeichen zählen, nichts wird
// umgeformt. 66 Zeichen ohne Verwechslungsgefahr (kein I/l/1, O/o/0), 12 Stellen ≈ 72 Bit, aus jeder Gruppe mindestens eins.
const GRUPPEN = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!#$%&*+=?@"];
const ZEICHEN = GRUPPEN.join("");
export const LAENGE = 12;

function neuerCode() {
  for (;;) {
    const code = Array.from({ length: LAENGE }, () => ZEICHEN[crypto.randomInt(ZEICHEN.length)]).join("");
    if (GRUPPEN.every((g) => [...code].some((z) => g.includes(z)))) return code;
  }
}

const hashVon = (code, salz) => crypto.scryptSync(code, salz, 32);

export const liste = (objektId) => db.getPortalZugaenge(objektId);

// Erzeugt einen Code für eine Firma oder ersetzt ihren bisherigen (der alte gilt danach nicht mehr).
// objektIds: Sicht der Person; einen Code gibt es nur für Firmen, die sie auch vergeben dürfte.
export function vergib(objektId, nachunternehmerId, benutzer, objektIds = [objektId]) {
  const firma = db.getNachunternehmerById(nachunternehmerId);
  if (!firma) return { success: false, status: 404, message: "Diese Firma gibt es nicht." };
  if (!darfZuweisen(nachunternehmerId, objektIds)) return { success: false, status: 403, message: "Diese Firma arbeitet nicht in Ihren Objekten." };
  const code = neuerCode();
  const salz = crypto.randomBytes(16).toString("hex");
  db.setzePortalZugang({ objektId, nachunternehmerId, salz, hash: hashVon(code, salz).toString("hex"), benutzerId: benutzer?.id });
  return { success: true, code, firma: firma.firma };
}

export function sperre(objektId, nachunternehmerId) {
  return db.sperrePortalZugang(objektId, nachunternehmerId)
    ? { success: true }
    : { success: false, status: 404, message: "Für diese Firma gibt es keinen aktiven Zugang." };
}

// Prüft einen Code gegen die aktiven Zugänge des Objekts. Ergebnis: { zugangId, nachunternehmerId, firma } oder null
export function pruefe(objektId, code) {
  if (typeof code !== "string" || code.length !== LAENGE) return null;
  for (const z of db.getAktivePortalZugaenge(objektId)) {
    const erwartet = Buffer.from(z.code_hash, "hex");
    const ist = hashVon(code, z.code_salz);
    if (erwartet.length === ist.length && crypto.timingSafeEqual(erwartet, ist)) {
      return { zugangId: z.id, nachunternehmerId: z.nachunternehmer_id, firma: z.firma };
    }
  }
  return null;
}
