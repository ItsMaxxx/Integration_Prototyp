"use strict";

import { styleText } from "node:util";
import * as db from "./database.js";
import * as mail from "../controller/lib/mail.js";
import * as einstellungenModel from "./einstellungenModel.js";
import { objektPfad } from "./adresseModel.js";
import { heuteIso, mitAmpel, plusTage, tageZwischen } from "../controller/lib/plan.js";

// E-Mail-Erinnerungen an Objektleitungen, je nach Einstellungen › Benachrichtigungen.
// Jede Erinnerung geht genau einmal raus: Nach dem Versand steht sie in `erinnerungen`. Scheitert der Versand oder
// ist kein SMTP eingerichtet, bleibt sie offen und wird später nachgeholt.

const STUNDE = 60 * 60 * 1000;
const PRUEFFALL_TAGE = 3;
const ART = { wartung: "Wartung", sv_pruefung: "SV-Prüfung", sonstiges: "Leistung" };

const datum = (iso) => iso.slice(0, 10).split("-").reverse().join(".");

// Kalenderwoche als Schlüssel der Wochenliste: das Datum des Montags
export function montag(iso) {
  const [j, m, t] = iso.split("-").map(Number);
  return plusTage(iso, -((new Date(j, m - 1, t).getDay() + 6) % 7));
}

// Stellt zusammen, was eine Person heute bekommen soll. Ergebnis: Liste von { betreff, text, merken: [Erinnerungen] }
export function faelligeMails(benutzer, heute = heuteIso()) {
  const objekte = db.getAlleObjekte().filter((o) => o.objektleitung_id === benutzer.id);
  if (objekte.length === 0) return [];
  const ids = objekte.map((o) => o.id);
  const pfade = new Map(objekte.map((o) => [o.id, objektPfad(o)]));
  const { benachrichtigungen } = einstellungenModel.lesen(benutzer.id);
  const termine = mitAmpel(db.getAlleTermine(ids), heute, einstellungenModel.vorwarnungMonate(benutzer.id));
  const neu = (e) => !db.hatErinnerung({ ...e, empfaengerId: benutzer.id });
  const zeile = (t) => `- ${datum(t.faellig_am)}  ${t.anlage}, ${ART[t.art]} (${t.objekt_name})\n  ${mail.link(`${pfade.get(t.objekt_id)}/anlagen/${t.anlage_slug}`)}`;
  const mails = [];
  const anrede = `Guten Tag ${benutzer.name},\n\n`;

  if (benachrichtigungen.gelb) {
    const gelb = termine.filter((t) => t.ampel === "gelb" && neu({ art: "gelb", terminId: t.id }));
    if (gelb.length) {
      mails.push({
        betreff: `PROOFM: ${gelb.length === 1 ? "1 Leistung" : `${gelb.length} Leistungen`} jetzt beauftragen`,
        text: `${anrede}diese Leistungen liegen in Ihrer Vorwarnzeit und sind noch nicht beauftragt:\n\n${gelb.map(zeile).join("\n")}`,
        merken: gelb.map((t) => ({ art: "gelb", terminId: t.id })),
      });
    }
  }

  // Montags, an den Folgetagen nur noch, wenn es am Montag nicht geklappt hat
  const woche = montag(heute);
  if (benachrichtigungen.wochenliste && neu({ art: "wochenliste", schluessel: woche })) {
    const sonntag = plusTage(woche, 6);
    const dieseWoche = termine.filter((t) => t.status === "offen" && t.faellig_am >= woche && t.faellig_am <= sonntag);
    const rot = termine.filter((t) => t.ampel === "rot" && t.faellig_am < woche);
    const offen = termine.filter((t) => t.ampel === "gelb");
    const block = (titel, liste) => `${titel} (${liste.length})\n${liste.length ? liste.map(zeile).join("\n") : "- nichts"}`;
    mails.push({
      betreff: `PROOFM: Ihre Woche ab ${datum(woche)}`,
      text: anrede + [block("Diese Woche fällig", dieseWoche), block("Überfällig", rot), block("Noch nicht beauftragt", offen)].join("\n\n"),
      merken: [{ art: "wochenliste", schluessel: woche }],
    });
  }

  const protokolle = db.getProtokolle({ objektIds: ids });
  const berichtLink = (p) => mail.link(`${pfade.get(p.objekt_id)}/nachweise/${p.zuordnung === "pruefen" ? `prueffaelle/${p.nummer}` : "protokolle"}`);
  if (benachrichtigungen.prueffall) {
    const alt = protokolle.filter(
      (p) => p.zuordnung === "pruefen" && tageZwischen(p.eingegangen_am, heute) > PRUEFFALL_TAGE && neu({ art: "prueffall", protokollId: p.id }),
    );
    if (alt.length) {
      mails.push({
        betreff: `PROOFM: ${alt.length === 1 ? "1 Prüffall wartet" : `${alt.length} Prüffälle warten`} auf Ihre Entscheidung`,
        text: `${anrede}diese Berichte zählen erst als Nachweis, wenn Sie sie zuordnen:\n\n${alt.map((p) => `- ${p.dateiname} (${p.objekt_name}), eingegangen ${datum(p.eingegangen_am)}\n  ${berichtLink(p)}`).join("\n")}`,
        merken: alt.map((p) => ({ art: "prueffall", protokollId: p.id })),
      });
    }
  }
  if (benachrichtigungen.jederNachweis) {
    // Nur was seit gestern kam, damit beim Einschalten nicht die ganze Historie verschickt wird
    const gestern = plusTage(heute, -1);
    const frisch = protokolle.filter(
      (p) => ["auto", "manuell"].includes(p.zuordnung) && p.eingegangen_am >= gestern && neu({ art: "nachweis", protokollId: p.id }),
    );
    if (frisch.length) {
      mails.push({
        betreff: `PROOFM: ${frisch.length === 1 ? "1 neuer Nachweis" : `${frisch.length} neue Nachweise`}`,
        text: `${anrede}neu zugeordnet:\n\n${frisch.map((p) => `- ${p.anlage}, ${ART[p.art]} (${p.objekt_name}): ${p.dateiname}\n  ${berichtLink(p)}`).join("\n")}`,
        merken: frisch.map((p) => ({ art: "nachweis", protokollId: p.id })),
      });
    }
  }
  return mails;
}

// Ohne SMTP landet jede Mail nur einmal je Programmlauf im Log, sonst stünde sie dort jede Stunde
const imLog = new Set();

export async function versendeFaellige(heute = heuteIso()) {
  for (const benutzer of db.getAlleBenutzer()) {
    for (const m of faelligeMails(benutzer, heute)) {
      const schluessel = `${benutzer.id}|${JSON.stringify(m.merken)}`;
      if (!mail.istAktiv() && imLog.has(schluessel)) continue;
      const ok = await mail.sende({ an: benutzer, betreff: m.betreff, text: `${m.text}\n\nWelche E-Mails Sie bekommen, stellen Sie hier ein:\n${mail.link("/einstellungen/benachrichtigungen")}\n` });
      if (ok) db.transaction(() => m.merken.forEach((e) => db.insertErinnerung({ ...e, empfaengerId: benutzer.id })));
      else if (!mail.istAktiv()) imLog.add(schluessel);
    }
  }
}

// Stündlicher Lauf; der erste kurz nach dem Start
export function starteJob() {
  const lauf = () => versendeFaellige().catch((err) => console.error(styleText("red", "Fehler im E-Mail-Job: " + err.message)));
  setTimeout(lauf, 10_000).unref();
  setInterval(lauf, STUNDE).unref();
}

// Leitung erinnert die Objektleitung an einen Termin oder Prüffall. Der Hinweis steht sofort in deren Übersicht,
// mit eingerichtetem SMTP kommt zusätzlich eine E-Mail.
export function erinnere({ terminId, protokollId }, objektId, von) {
  const objekt = db.getObjektById(objektId);
  const termin = terminId ? db.getTerminById(terminId) : null;
  const protokoll = protokollId ? db.getProtokollById(protokollId) : null;
  if (termin ? termin.status !== "offen" : protokoll.zuordnung !== "pruefen") return { success: false, message: "Der Fall ist schon erledigt." };
  const empfaenger = db.getAlleBenutzer().find((b) => b.id === objekt.objektleitung_id);
  if (!empfaenger) return { success: false, message: `${objekt.name} hat noch keine Objektleitung.` };

  db.insertErinnerung({ art: "leitung", empfaengerId: empfaenger.id, vonId: von.id, terminId, protokollId });
  const pfad = objektPfad(objekt);
  const worum = termin
    ? `${termin.anlage}, ${ART[termin.art]} mit Frist ${datum(termin.faellig_am)} in ${objekt.name}:\n${mail.link(`${pfad}/anlagen/${termin.anlage_slug}`)}`
    : `Prüffall ${protokoll.dateiname} in ${objekt.name}:\n${mail.link(`${pfad}/nachweise/prueffaelle/${protokoll.nummer}`)}`;
  mail.sende({ an: empfaenger, betreff: "PROOFM: Bitte um Klärung", text: `Guten Tag ${empfaenger.name},\n\n${von.name} bittet um Klärung:\n\n${worum}\n` });
  return { success: true, message: `Erinnerung an ${empfaenger.name} gesendet.` };
}
