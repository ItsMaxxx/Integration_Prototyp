"use strict";

import * as db from "./database.js";

// Die Firmen gelten für das ganze Unternehmen, jede Ebene sieht aber nur die Kontakte ihrer eigenen Objekte.
//   eigene   Leistungen der Firma in den sichtbaren Objekten
//   gesamt   Leistungen in allen Objekten
//   einsatz_eigene / einsatz_gesamt   dasselbe plus Zugangscodes der Upload-Seite; einsatz_gesamt 0 = neu angelegt

const istSichtbar = (n) => n.einsatz_eigene > 0 || n.einsatz_gesamt === 0;

// Vergeben (an eine Leistung, als Zugangscode) lässt sich nur eine Firma, deren Kontakte die Person ohnehin sieht.
// Sonst würde eine fremde Firma durch die Zuweisung zur „eigenen“, und ihre Kontakte und Konditionen lägen offen.
export const darfZuweisen = (id, objektIds) => {
  const firma = db.getNachunternehmerMitEinsatz(objektIds).find((n) => n.id === Number(id));
  return Boolean(firma && istSichtbar(firma));
};

// Alle Firmen, weil jede bei der Vergabe wählbar ist; von fremden nur der Name
export const liste = (objektIds) =>
  db.getNachunternehmerMitEinsatz(objektIds).map(({ gesamt, eigene, zugaenge_gesamt, zugaenge_eigene, einsatz_gesamt, einsatz_eigene, ...n }) =>
    istSichtbar({ einsatz_gesamt, einsatz_eigene })
      ? { ...n, kontakt: true, leistungen: eigene, auchAnderswo: einsatz_gesamt > einsatz_eigene }
      : { id: n.id, firma: n.firma, kontakt: false },
  );

// null = darf bearbeitet werden, sonst die Absage
function sperre(id, objektIds) {
  const firma = db.getNachunternehmerMitEinsatz(objektIds).find((n) => n.id === id);
  if (!firma) return { success: false, status: 404, message: "Diese Firma gibt es nicht." };
  if (!istSichtbar(firma)) return { success: false, status: 403, message: "Diese Firma arbeitet nicht in Ihren Objekten." };
  return null;
}

// Nur Text, gekürzt; alles andere aus dem Rumpf wird ignoriert
const text = (wert, laenge) => (typeof wert === "string" || typeof wert === "number" ? String(wert).trim().slice(0, laenge) || null : null);
const bereinigt = (a) => ({
  firma: text(a?.firma, 120),
  ansprechpartner: text(a?.ansprechpartner, 120),
  email: text(a?.email, 160),
  telefon: text(a?.telefon, 60),
  konditionen: text(a?.konditionen, 500),
});

export function anlegen(eingabe) {
  const angaben = bereinigt(eingabe);
  if (!angaben.firma) return { success: false, status: 400, message: "Firma fehlt." };
  return { success: true, id: db.insertNachunternehmer(angaben) };
}

export function aendern(id, eingabe, objektIds) {
  const angaben = bereinigt(eingabe);
  if (!angaben.firma) return { success: false, status: 400, message: "Firma fehlt." };
  const absage = sperre(id, objektIds);
  if (absage) return absage;
  db.updateNachunternehmer(id, angaben);
  return { success: true };
}

// Beim Löschen verlieren alle Leistungen der Firma ihre Vergabe und alle Zugangscodes ihre Gültigkeit, auch in fremden
// Objekten. Deshalb geht es nur, solange sie dort weder beauftragt ist noch einen Code hat.
export function loeschen(id, objektIds) {
  const absage = sperre(id, objektIds);
  if (absage) return absage;
  const { einsatz_gesamt, einsatz_eigene } = db.getNachunternehmerMitEinsatz(objektIds).find((n) => n.id === id);
  if (einsatz_gesamt > einsatz_eigene) return { success: false, status: 409, message: "Diese Firma arbeitet auch in anderen Objekten und lässt sich deshalb nicht löschen." };
  db.deleteNachunternehmer(id);
  return { success: true };
}
