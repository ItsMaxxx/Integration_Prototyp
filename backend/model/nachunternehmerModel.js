"use strict";

import * as db from "./database.js";

// Die Firmen gelten für das ganze Unternehmen, jede Ebene sieht aber nur die Kontakte ihrer eigenen Objekte.
//   eigene   Leistungen der Firma in den sichtbaren Objekten
//   gesamt   Leistungen in allen Objekten; 0 = neu angelegt, noch nirgends beauftragt

const istSichtbar = (n) => n.eigene > 0 || n.gesamt === 0;

// Alle Firmen, weil jede bei der Vergabe wählbar ist; von fremden nur der Name
export const liste = (objektIds) =>
  db.getNachunternehmerMitEinsatz(objektIds).map(({ gesamt, eigene, ...n }) =>
    istSichtbar({ gesamt, eigene }) ? { ...n, kontakt: true, leistungen: eigene, auchAnderswo: gesamt > eigene } : { id: n.id, firma: n.firma, kontakt: false },
  );

// null = darf bearbeitet werden, sonst die Absage
function sperre(id, objektIds) {
  const firma = db.getNachunternehmerMitEinsatz(objektIds).find((n) => n.id === id);
  if (!firma) return { success: false, status: 404, message: "Diese Firma gibt es nicht." };
  if (!istSichtbar(firma)) return { success: false, status: 403, message: "Diese Firma arbeitet nicht in Ihren Objekten." };
  return null;
}

export function anlegen(angaben) {
  if (!angaben?.firma?.trim()) return { success: false, status: 400, message: "Firma fehlt." };
  return { success: true, id: db.insertNachunternehmer(angaben) };
}

export function aendern(id, angaben, objektIds) {
  if (!angaben?.firma?.trim()) return { success: false, status: 400, message: "Firma fehlt." };
  const absage = sperre(id, objektIds);
  if (absage) return absage;
  db.updateNachunternehmer(id, angaben);
  return { success: true };
}

// Beim Löschen verlieren alle Leistungen der Firma ihre Vergabe, auch die in fremden Objekten. Deshalb geht es nur,
// solange sie dort nicht beauftragt ist.
export function loeschen(id, objektIds) {
  const absage = sperre(id, objektIds);
  if (absage) return absage;
  const { gesamt, eigene } = db.getNachunternehmerMitEinsatz(objektIds).find((n) => n.id === id);
  if (gesamt > eigene) return { success: false, status: 409, message: "Diese Firma arbeitet auch in anderen Objekten und lässt sich deshalb nicht löschen." };
  db.deleteNachunternehmer(id);
  return { success: true };
}
