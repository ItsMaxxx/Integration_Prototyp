"use strict";

import { styleText } from "node:util";
import * as db from "./database.js";
import { VORWARNUNG_STANDARD_MONATE } from "../controller/lib/plan.js";
import { einheitPfad } from "./adresseModel.js";

export const STANDARD_STARTSEITE = "/meine-objekte/uebersicht";

export const BENACHRICHTIGUNGEN = {
  gelb: { titel: "Leistung wird gelb", text: "E-Mail, sobald eine Leistung in Ihre Vorwarnzeit kommt und noch nicht beauftragt ist.", standard: true },
  wochenliste: { titel: "Wochenliste am Montag", text: "Was diese Woche fällig ist und was noch nicht beauftragt ist.", standard: true },
  jederNachweis: { titel: "Jeder zugeordnete Nachweis", text: "E-Mail bei jedem zugeordneten Protokoll. Kann viele Mails erzeugen.", standard: false },
  prueffall: { titel: "Prüffall länger als 3 Tage offen", text: "Erinnerung, bevor der Fall an die Bereichsleitung geht.", standard: true },
};

// Persönliche Einstellungen mit Standardwerten, wenn noch nichts gespeichert ist
export function lesen(benutzerId, standardStartseite = STANDARD_STARTSEITE) {
  const zeile = benutzerId ? db.getEinstellungen(benutzerId) : null;
  let gespeichert = {};
  try {
    gespeichert = zeile?.benachrichtigungen ? JSON.parse(zeile.benachrichtigungen) : {};
  } catch {
    gespeichert = {};
  }
  return {
    vorwarnungMonate: zeile?.vorwarnung_monate ?? VORWARNUNG_STANDARD_MONATE,
    vorwarnungWartungMonate: zeile?.vorwarnung_wartung_monate ?? null,
    benachrichtigungen: Object.fromEntries(
      Object.entries(BENACHRICHTIGUNGEN).map(([k, b]) => [k, typeof gespeichert[k] === "boolean" ? gespeichert[k] : b.standard]),
    ),
    startseite: zeile?.startseite || standardStartseite,
    standardVorwarnung: VORWARNUNG_STANDARD_MONATE,
  };
}

export function speichern(benutzerId, eingabe = {}) {
  try {
    const bisher = lesen(benutzerId);
    const monate = eingabe.vorwarnungMonate ?? bisher.vorwarnungMonate;
    if (!Number.isInteger(monate) || monate < 1 || monate > 24) {
      return { success: false, message: "Die Vorwarnzeit muss zwischen 1 und 24 Monaten liegen." };
    }
    const wartung = eingabe.vorwarnungWartungMonate === undefined ? bisher.vorwarnungWartungMonate : eingabe.vorwarnungWartungMonate;
    if (wartung !== null && (!Number.isInteger(wartung) || wartung < 1 || wartung > monate)) {
      return { success: false, message: "Die Vorwarnzeit für Wartungen muss zwischen 1 Monat und Ihrer allgemeinen Vorwarnzeit liegen." };
    }
    const startseite = eingabe.startseite ?? bisher.startseite;
    if (typeof startseite !== "string" || !/^\/[a-z0-9\-/?=&_.%]*$/i.test(startseite) || startseite.startsWith("//")) {
      return { success: false, message: "Die Startseite muss eine Adresse innerhalb von PROOFM sein, z. B. /meine-objekte/uebersicht." };
    }
    const benachrichtigungen = { ...bisher.benachrichtigungen };
    for (const k of Object.keys(BENACHRICHTIGUNGEN)) {
      if (typeof eingabe.benachrichtigungen?.[k] === "boolean") benachrichtigungen[k] = eingabe.benachrichtigungen[k];
    }
    db.upsertEinstellungen(benutzerId, {
      vorwarnungMonate: monate,
      vorwarnungWartungMonate: wartung,
      benachrichtigungen: JSON.stringify(benachrichtigungen),
      startseite,
    });
    return { success: true, einstellungen: lesen(benutzerId) };
  } catch (err) {
    console.error(styleText("red", "Fehler in einstellungenModel.speichern: " + err.message));
    return { success: false, message: "Einstellungen konnten nicht gespeichert werden." };
  }
}

// Startseite nach der Anmeldung. Die gespeicherte gilt für die erste Rolle der Person; nach „Ansicht als“
// öffnet sich die Startseite der gewählten Ebene, weil die gespeicherte dort gesperrt sein kann.
export function startseiteFuer(user) {
  const standard = ebenenPfad(user);
  return user.ansichtId === user.ansichten?.[0]?.id ? lesen(user.id, standard).startseite : standard;
}

const ebenenPfad = (user) => `${heimFuer(user)}/uebersicht`;

// Oberste Ebene der aktiven Rolle: /rhein-main, /rhein-main/frankfurt oder /meine-objekte
export function heimFuer(user) {
  return (user.rolle !== "objektleitung" && user.einheitId && einheitPfad(user.einheitId)) || "/meine-objekte";
}

// Vorwarnzeit für die Ampel: Zahl oder { standard, wartung } (siehe plan.monateFuer)
export function vorwarnungMonate(benutzerId) {
  const e = lesen(benutzerId);
  return e.vorwarnungWartungMonate ? { standard: e.vorwarnungMonate, wartung: e.vorwarnungWartungMonate } : e.vorwarnungMonate;
}

// Bequem für Routen: Vorwarnzeit der angemeldeten Person
export const vorwarnungFuer = (req) => vorwarnungMonate(req.session?.user?.id);
