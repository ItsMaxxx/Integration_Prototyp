"use strict";

// Statuskette eines Mangels vom Prüfbericht bis zur bestandenen Nachprüfung.
// Ein Wechsel ist nur um genau eine Stufe vor oder zurück erlaubt.

export const STUFEN = ["gemeldet", "angebot", "freigabe", "beauftragt", "behoben", "freimeldung", "nachpruefung"];

const NOTIZ = {
  gemeldet: "Zurück auf gemeldet",
  angebot: "Angebot bei der Firma angefordert",
  freigabe: "Angebot liegt vor, wartet auf Freigabe",
  beauftragt: "Auftrag erteilt",
  behoben: "Firma meldet: behoben",
  freimeldung: "Freimeldung an Auftraggeber gesendet",
  nachpruefung: "Nachprüfung bestanden",
};

export const KATEGORIEN = ["ohne Einstufung", "geringer Mangel", "erheblicher Mangel", "VdS-Kategorie"];

export const istAbgeschlossen = (status) => status === "nachpruefung";

// Braucht das Angebot die Freigabe der Leitung? (über der Freigabegrenze und noch nicht freigegeben)
export function brauchtFreigabe(mangel, grenzeEur) {
  return mangel.status === "freigabe" && mangel.angebot_eur !== null && mangel.angebot_eur > grenzeEur && !mangel.freigegeben_am;
}

// Prüft einen Statuswechsel. Ergebnis: { erlaubt, message?, notiz? }
export function pruefeWechsel(mangel, neu, grenzeEur) {
  const von = STUFEN.indexOf(mangel.status);
  const nach = STUFEN.indexOf(neu);
  if (nach === -1) return { erlaubt: false, message: "Diesen Status gibt es nicht." };
  if (Math.abs(nach - von) !== 1) {
    return { erlaubt: false, message: "Ein Mangel geht immer nur einen Schritt vor oder zurück." };
  }
  if (nach < von) return { erlaubt: true, notiz: `Schritt zurück: ${NOTIZ[neu].replace(/^Zurück auf /, "")}` };
  if (neu === "freigabe" && mangel.angebot_eur === null) {
    return { erlaubt: false, message: "Bitte zuerst die Angebotssumme eintragen." };
  }
  if (neu === "beauftragt" && brauchtFreigabe(mangel, grenzeEur)) {
    return {
      erlaubt: false,
      message: `Das Angebot liegt über der Freigabegrenze von ${grenzeEur.toLocaleString("de-DE")} €. Die Bereichsleitung muss es zuerst freigeben.`,
    };
  }
  return { erlaubt: true, notiz: NOTIZ[neu] };
}
