"use strict";

import { heuteIso, isoDatum, istVergeben, kennzahlen, plusMonate, tageZwischen } from "./plan.js";

// Kennzahlen für die Cockpits von Niederlassungs- und Bereichsleitung. Reine Funktionen auf Listen von Terminen.

// Die Leitungskennzahl „Vergabe gesichert“ rechnet fest mit 6 Monaten, damit Objekte und Bereiche vergleichbar
// bleiben (die Vorwarnzeit ist persönlich und würde je Person andere Werte liefern).
export const VERGABE_MONATE = 6;

export const ZIELE_STANDARD = { zielQuote: 95, freigabeGrenzeEur: 5000, eingreifenUnter: 80, prueffallTage: 5 };

const prozent = (teil, ganzes) => (ganzes === 0 ? null : Math.round((teil / ganzes) * 100));

// Ab wann der Nachweis in PROOFM vorlag: Eingang des Berichts, ersatzweise das Durchführungsdatum
const nachweisAm = (t) => t.nachweis_eingang || t.nachgewiesen_am;

// Nachweisquote zu einem früheren Zeitpunkt, rückwirkend aus Frist und Eingang des Nachweises.
// `bis` zählt selbst nicht mehr dazu. null = damals war noch nichts fällig und nichts nachgewiesen.
export function quoteVor(termine, bis) {
  let nachgewiesen = 0;
  let offen = 0;
  for (const t of termine) {
    const am = t.status === "nachgewiesen" ? nachweisAm(t) : null;
    if (am && am < bis) nachgewiesen++;
    else if (t.faellig_am < bis) offen++;
  }
  return prozent(nachgewiesen, nachgewiesen + offen);
}

// Nachweisquote heute; gleiche Formel wie kennzahlen(), aber null statt 100, solange nichts fällig war
export function quoteHeute(termine, heute = heuteIso()) {
  const k = kennzahlen(termine, heute);
  return k.gruen + k.rot === 0 ? null : k.nachweisquote;
}

// Verlauf: Quote je Monatsende, im laufenden Monat der heutige Stand
export function verlauf(termine, monate = 12, heute = heuteIso()) {
  const [jahr, monat] = heute.split("-").map(Number);
  return Array.from({ length: monate }, (_, i) => {
    const zurueck = monate - 1 - i;
    const folgemonat = isoDatum(new Date(jahr, monat - zurueck, 1));
    const schluessel = isoDatum(new Date(jahr, monat - 1 - zurueck, 1)).slice(0, 7);
    return { monat: schluessel, quote: zurueck === 0 ? quoteHeute(termine, heute) : quoteVor(termine, folgemonat) };
  });
}

const istUeberfaellig = (t, heute) => t.status === "offen" && t.faellig_am < heute;

export function ueberfaellig(termine, heute = heuteIso()) {
  return termine.filter((t) => istUeberfaellig(t, heute));
}

// Altersklassen überfälliger Termine in Tagen seit der Frist: bis 30, 31 bis 90, über 90.
// Die Grenzen sind vorläufig (Frage an die Praxis, siehe docs/Recherche_Grafiken.md).
export const ALTERSGRENZEN = [30, 90];

export function altersklassen(termine, heute = heuteIso()) {
  const klassen = { bis30: 0, bis90: 0, ueber90: 0 };
  for (const t of ueberfaellig(termine, heute)) {
    const tage = tageZwischen(t.faellig_am, heute);
    if (tage <= ALTERSGRENZEN[0]) klassen.bis30++;
    else if (tage <= ALTERSGRENZEN[1]) klassen.bis90++;
    else klassen.ueber90++;
  }
  return klassen;
}

// Nachgewiesen, aber erst nach der Frist in PROOFM eingegangen: zählt in der Nachweisquote als erfüllt, wird aber
// als „verspätet erfüllt“ ausgewiesen
const istVerspaetet = (t) => t.status === "nachgewiesen" && !(nachweisAm(t) && nachweisAm(t) <= t.faellig_am);

// Bilanz je Fälligkeitsmonat: fristgerecht = Nachweis lag bis zur Frist in PROOFM vor, verspaetet = danach,
// fehlt = überfällig. Termine, die noch nicht fällig und nicht nachgewiesen sind, zählen nicht.
// Anders als die Nachweisquote (kumuliert seit Planbeginn) zeigt sie jeden Monat für sich.
export function monatsbilanz(termine, monate = 12, heute = heuteIso()) {
  const [jahr, monat] = heute.split("-").map(Number);
  const liste = Array.from({ length: monate }, (_, i) => ({
    monat: isoDatum(new Date(jahr, monat - monate + i, 1)).slice(0, 7),
    fristgerecht: 0,
    verspaetet: 0,
    fehlt: 0,
  }));
  const index = new Map(liste.map((m) => [m.monat, m]));
  for (const t of termine) {
    const m = index.get(t.faellig_am.slice(0, 7));
    if (!m) continue;
    if (t.status === "nachgewiesen") {
      if (istVerspaetet(t)) m.verspaetet++;
      else m.fristgerecht++;
    } else if (t.faellig_am < heute) m.fehlt++;
  }
  return liste;
}

// Termine der nächsten 6 Monate: wie viele sind beauftragt?
export function vergabeGesichert(termine, heute = heuteIso()) {
  const bis = plusMonate(heute, VERGABE_MONATE);
  const anstehend = termine.filter((t) => t.status === "offen" && t.faellig_am >= heute && t.faellig_am <= bis);
  const gesichert = anstehend.filter(istVergeben).length;
  return { gesichert, gesamt: anstehend.length, prozent: prozent(gesichert, anstehend.length) };
}

// Stand eines Objekts. Die Regel gilt auf allen Ebenen gleich, damit die Summen der Bereiche die der Niederlassung ergeben.
//   ohne_plan    keine Termine, also kein LV eingelesen: Es gibt nichts, woran man das Objekt messen könnte
//   eingreifen   SV-Prüfung überfällig oder Nachweisquote unter der Grenze
//   beobachten   Wartung überfällig, Vergabe der nächsten 6 Monate offen oder Prüffall offen
//   im_plan      sonst
export function objektStand({ ohnePlan = false, svUeberfaellig, wartungUeberfaellig, quote, vergabe, prueffaelle }, eingreifenUnter = ZIELE_STANDARD.eingreifenUnter) {
  if (ohnePlan) return "ohne_plan";
  if (svUeberfaellig > 0 || (quote !== null && quote < eingreifenUnter)) return "eingreifen";
  if (wartungUeberfaellig > 0 || vergabe.gesichert < vergabe.gesamt || prueffaelle > 0) return "beobachten";
  return "im_plan";
}

// Monate unter Ziel bzw. unter der Eingreifgrenze, gezählt über die Monatsenden der letzten n Monate (der laufende Monat
// mit dem heutigen Stand). Trennt den einen schlechten Monat vom Dauerzustand. Monate ohne Quote zählen nicht.
export function monateUnter(termine, { zielQuote, eingreifenUnter }, n = 6, heute = heuteIso()) {
  const punkte = verlauf(termine, n, heute).map((p) => p.quote).filter((q) => q !== null);
  return {
    monate: n,
    unterZiel: punkte.filter((q) => q < zielQuote).length,
    unterGrenze: punkte.filter((q) => q < eingreifenUnter).length,
  };
}

// Ab wann ein Fall für die Niederlassung zählt: eine SV-Prüfung, die länger als die obere Altersgrenze (90 Tage)
// überfällig ist, und eine Entscheidung (Freigabe, Prüffall), die länger als ENTSCHEIDUNG_TAGE offen liegt.
export const ENTSCHEIDUNG_TAGE = 14;

// Ab so vielen der letzten 6 Monatsenden unter Ziel gilt die Quote als dauerhaft zu niedrig
export const DAUER_MONATE = 3;

// Gründe, aus denen ein Bereich die Aufmerksamkeit der Niederlassung braucht. Leere Liste = keiner.
//   quote          Nachweisquote unter der Eingreifgrenze
//   dauer          Nachweisquote an mindestens DAUER_MONATE der letzten 6 Monatsenden unter Ziel
//   sv             SV-Prüfung länger als 90 Tage überfällig
//   entscheidung   Freigabe oder Prüffall länger als ENTSCHEIDUNG_TAGE offen
//   zustaendigkeit ohne Bereichsleitung, Objekt ohne Objektleitung oder ohne Plan
export function bereichGruende({ quote, unterZiel = 0, svUeber90, entscheidungenLange, ohneBereichsleitung, ohneObjektleitung, ohnePlan }, eingreifenUnter) {
  const gruende = [];
  if (quote !== null && quote < eingreifenUnter) gruende.push("quote");
  else if (unterZiel >= DAUER_MONATE) gruende.push("dauer");
  if (svUeber90 > 0) gruende.push("sv");
  if (entscheidungenLange > 0) gruende.push("entscheidung");
  if (ohneBereichsleitung || ohneObjektleitung > 0 || ohnePlan > 0) gruende.push("zustaendigkeit");
  return gruende;
}

// Überblick für ein Objekt, einen Bereich oder eine Niederlassung
export function ueberblick(termine, heute = heuteIso()) {
  const rot = ueberfaellig(termine, heute);
  const sv = rot.filter((t) => t.art === "sv_pruefung");
  const quote = quoteHeute(termine, heute);
  const monatsanfang = `${heute.slice(0, 7)}-01`;
  const differenz = (frueher) => (quote === null || frueher === null ? null : quote - frueher);
  return {
    quote,
    zumVormonat: differenz(quoteVor(termine, monatsanfang)),
    dreiMonate: differenz(quoteVor(termine, plusMonate(monatsanfang, -2))),
    ueberfaellig: rot.length,
    svUeberfaellig: sv.length,
    wartungUeberfaellig: rot.length - sv.length,
    svObjekte: new Set(sv.map((t) => t.objekt_id)).size,
    svAeltesterTage: sv.length ? Math.max(...sv.map((t) => tageZwischen(t.faellig_am, heute))) : 0,
    alter: altersklassen(termine, heute),
    svAlter: altersklassen(sv, heute),
    verspaetet: termine.filter(istVerspaetet).length,
    vergabe: vergabeGesichert(termine, heute),
  };
}

// Matrix Gewerk × Spalte (Bereich bzw. Objekt). metrik: ueberfaellig | nicht_beauftragt (nächste 6 Monate)
export function gewerkMatrix(termine, spalteVon, metrik = "ueberfaellig", heute = heuteIso()) {
  const bis = plusMonate(heute, VERGABE_MONATE);
  const zaehlt =
    metrik === "nicht_beauftragt"
      ? (t) => t.status === "offen" && t.faellig_am >= heute && t.faellig_am <= bis && !istVergeben(t)
      : (t) => istUeberfaellig(t, heute);
  const gewerke = new Map();
  for (const t of termine) {
    const gewerk = t.gewerk || "ohne Gewerk";
    if (!gewerke.has(gewerk)) gewerke.set(gewerk, {});
    if (!zaehlt(t)) continue;
    const zeile = gewerke.get(gewerk);
    const spalte = spalteVon(t);
    zeile[spalte] = (zeile[spalte] || 0) + 1;
  }
  return [...gewerke.entries()]
    .map(([gewerk, werte]) => ({ gewerk, werte, summe: Object.values(werte).reduce((s, n) => s + n, 0) }))
    .sort((a, b) => b.summe - a.summe || a.gewerk.localeCompare(b.gewerk));
}

// Pünktlichkeit je ausführender Firma, letzte 12 Monate: Nachweis lag bis zur Frist in PROOFM vor.
// Interne Teams erscheinen als eine Zeile. Die schwächsten stehen zuerst.
// bereichVon (optional): Termin → Bereich; dann zählt bereiche, in wie vielen Bereichen die Firma arbeitet.
export function puenktlichkeit(termine, heute = heuteIso(), bereichVon = null) {
  const ab = plusMonate(heute, -12);
  const firmen = new Map();
  for (const t of termine) {
    if (t.faellig_am < ab || t.faellig_am >= heute) continue;
    const name = t.nachunternehmer_firma || (istVergeben(t) ? "intern, eigene Teams" : null);
    if (!name) continue;
    if (!firmen.has(name)) firmen.set(name, { firma: name, nachunternehmerId: t.nachunternehmer_id || null, gewerke: new Set(), bereiche: new Set(), termine: 0, puenktlich: 0, ueberfaellig: 0 });
    const f = firmen.get(name);
    if (t.gewerk) f.gewerke.add(t.gewerk);
    if (bereichVon) f.bereiche.add(bereichVon(t));
    f.termine++;
    if (t.status === "nachgewiesen" && nachweisAm(t) <= t.faellig_am) f.puenktlich++;
    if (istUeberfaellig(t, heute)) f.ueberfaellig++;
  }
  return [...firmen.values()]
    .map((f) => ({ ...f, gewerke: [...f.gewerke].sort(), bereiche: bereichVon ? f.bereiche.size : null, prozent: prozent(f.puenktlich, f.termine) }))
    .sort((a, b) => a.prozent - b.prozent || b.termine - a.termine);
}
