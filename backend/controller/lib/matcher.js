"use strict";

import {
  findeGruppen,
  findeOrtszusaetze,
  findeNormen,
  normalisiere,
  findeArtSignal,
  enthaeltEquipmentNr,
  BEGRIFFSGRUPPEN,
  ORTSZUSAETZE,
} from "./fachbegriffe.js";
import { tageZwischen, heuteIso } from "./plan.js";

// Regelbasierte Nachweis-Engine: ordnet ein Protokoll dem passenden offenen Termin zu.
//
// Bewertung je Termin (0–1):
//   Equipment-Nr. der Anlage im Protokoll  +0,60 (stärkstes Merkmal, allein fast „sicher“)
//   Positionsnummer im Protokoll           +0,55
//   Anlagen-Begriffsgruppe                 +0,30 (anteilig)
//   Ortszusatz (Nord/Süd/Haus A)           +0,10 bzw. −0,15 bei Widerspruch
//   Art (Wartung/SV-Prüfung)               +0,10 bzw. −0,30 bei Widerspruch (trennt Wartung und SV-Prüfung
//                                          derselben Anlage, auch wenn beide über die Equipment-Nr. auf 1,0 kommen)
//   Norm im Protokoll                      +0,10
//   Nähe Durchführung ↔ Frist              bis +0,15
//
// Ab AUTO_SCHWELLE und mit genügend Abstand zur nächstbesten *anderen* Position
// wird automatisch zugeordnet – sonst wird das Protokoll ein Prüffall.
// Jede Bewertung liefert ihre Gründe mit, damit der Prüffall zeigen kann, warum ein Vorschlag passt.

export const AUTO_SCHWELLE = 0.8;
const MIN_ABSTAND = 0.15;

const ART_TEXT = { wartung: "Wartung", sv_pruefung: "SV-Prüfung", sonstiges: "sonstige Leistung" };

export function analysiereText(text) {
  const roh = String(text || "");
  return {
    text: roh,
    datum: findeDurchfuehrungsdatum(roh),
    posNrs: findePositionsnummern(roh),
    gruppen: findeGruppen(roh),
    orte: findeOrtszusaetze(roh),
    normen: findeNormen(roh).map((n) => normalisiere(n).replace(/\s/g, "")),
    art: findeArtSignal(roh),
  };
}

function findeDurchfuehrungsdatum(text) {
  const datumRe = /(\d{1,2})\.(\d{1,2})\.(\d{2,4})/;
  // Bevorzugt Datum hinter typischen Bezeichnern
  const bezeichner =
    /(prüfdatum|prüfung am|wartungsdatum|wartung am|durchgeführt am|datum der (prüfung|wartung|durchführung)|ausführungsdatum|inspektion am|datum)\s*:?\s*/i;
  const zeilen = text.split(/\r?\n/);
  for (const zeile of zeilen) {
    const m = zeile.match(bezeichner);
    if (m) {
      const d = zeile.slice(m.index).match(datumRe);
      if (d) return zuIso(d);
    }
  }
  const erstes = text.match(datumRe);
  return erstes ? zuIso(erstes) : null;
}

function zuIso(m) {
  let jahr = parseInt(m[3], 10);
  if (jahr < 100) jahr += 2000;
  const monat = parseInt(m[2], 10);
  const tag = parseInt(m[1], 10);
  if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return null;
  return `${jahr}-${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
}

function findePositionsnummern(text) {
  const treffer = new Set();
  const re = /(?:LV[-\s]?)?pos(?:ition)?\.?[\s:#]{0,6}(?:nr\.?[\s:#]{0,6})?(\d{1,3}(?:\.\d{1,3}){1,3})/gi;
  let m;
  while ((m = re.exec(text)) !== null) treffer.add(m[1]);
  return [...treffer];
}

// Bewertet alle offenen Termine eines Objekts und liefert Entscheidung + Top-3
export function ordneZu(analyse, offeneTermine) {
  const referenz = analyse.datum || heuteIso();
  const bewertet = offeneTermine.map((termin) => ({ termin, ...bewerte(analyse, termin, referenz) }));

  // Pro Position nur den Termin behalten, dessen Frist am besten passt
  const bestJePosition = new Map();
  for (const b of bewertet) {
    const bisher = bestJePosition.get(b.termin.position_id);
    if (!bisher || b.score > bisher.score) bestJePosition.set(b.termin.position_id, b);
  }
  const rangliste = [...bestJePosition.values()].sort((a, b) => b.score - a.score);

  // Nur ernsthafte Kandidaten vorschlagen – reine Datumsnähe reicht nicht
  const vorschlaege = rangliste.filter((r) => r.score >= 0.25).slice(0, 3).map(({ termin, score, gruende }) => ({
    termin_id: termin.id,
    score: round(score),
    pos_nr: termin.pos_nr,
    anlage: termin.anlage,
    art: termin.art ?? null,
    leistung: termin.leistung,
    faellig_am: termin.faellig_am,
    gruende,
  }));

  const beste = rangliste[0];
  const zweite = rangliste[1];
  if (!beste || beste.score < 0.25) {
    return { terminId: null, konfidenz: beste ? round(beste.score) : 0, zuordnung: "pruefen", vorschlaege };
  }
  const abstand = beste.score - (zweite ? zweite.score : 0);
  const sicher = beste.score >= AUTO_SCHWELLE && abstand >= MIN_ABSTAND;
  return {
    terminId: beste.termin.id,
    konfidenz: round(beste.score),
    zuordnung: sicher ? "auto" : "pruefen",
    vorschlaege,
  };
}

// Liefert { score, gruende: [{ merkmal, text, punkte }] }; Gründe mit 0 Punkten werden weggelassen
export function bewerte(analyse, termin, referenzDatum = analyse.datum || heuteIso()) {
  const gruende = [];
  const grund = (merkmal, text, punkte) => gruende.push({ merkmal, text, punkte: round(punkte) });

  if (termin.equipment_nr && enthaeltEquipmentNr(analyse.text, termin.equipment_nr)) {
    grund("equipment", `Equipment-Nr. ${termin.equipment_nr} steht im Bericht`, 0.6);
  }

  if (termin.pos_nr && analyse.posNrs.includes(termin.pos_nr)) {
    grund("position", `LV-Pos. ${termin.pos_nr} steht im Bericht`, 0.55);
  }

  const gruppen = String(termin.stichworte || "")
    .split(",")
    .filter(Boolean);
  const anlagenGruppen = gruppen.filter((g) => !ORTSZUSAETZE.includes(g));
  const ortGruppen = gruppen.filter((g) => !anlagenGruppen.includes(g));

  if (anlagenGruppen.length > 0) {
    const treffer = anlagenGruppen.filter((g) => analyse.gruppen.includes(g));
    if (treffer.length > 0) {
      const begriffe = treffer.map(gruppenName).join(", ");
      const anteil = treffer.length / anlagenGruppen.length;
      grund("anlage", anteil === 1 ? `Anlage passt (${begriffe})` : `Anlage passt teilweise (${begriffe})`, 0.3 * anteil);
    }
  }

  if (ortGruppen.length > 0 && analyse.orte.length > 0) {
    const passend = ortGruppen.find((o) => analyse.orte.includes(o));
    if (passend) grund("ort", `Ort „${gross(passend)}“ passt`, 0.1);
    else grund("ort", `Bericht nennt „${analyse.orte.map(gross).join(", ")}“, die Anlage ist „${ortGruppen.map(gross).join(", ")}“`, -0.15);
  }

  if (analyse.art && termin.art && termin.art !== "sonstiges") {
    if (analyse.art === termin.art) grund("art", `Bericht ist eine ${ART_TEXT[analyse.art]}`, 0.1);
    else grund("art", `Bericht ist eine ${ART_TEXT[analyse.art]}, die Pflicht eine ${ART_TEXT[termin.art]}`, -0.3);
  }

  if (termin.norm && analyse.normen.length > 0) {
    const normTermin = normalisiere(termin.norm).replace(/\s/g, "");
    if (analyse.normen.some((n) => normTermin.includes(n) || n.includes(normTermin))) {
      grund("norm", `Norm ${termin.norm} passt`, 0.1);
    }
  }

  // Zeitliche Nähe: innerhalb eines halben Zyklus um die Frist volle Punkte, danach abnehmend
  const abstandTage = Math.abs(tageZwischen(referenzDatum, termin.faellig_am));
  const fenster = Math.max(31, ((termin.zyklus_monate || 12) * 30) / 2);
  const naehe = 0.15 * Math.max(0, 1 - abstandTage / (fenster * 2));
  if (naehe >= 0.01) grund("datum", `Datum liegt ${abstandTage} Tage von der Frist ${deutschesDatum(termin.faellig_am)}`, naehe);

  const summe = gruende.reduce((s, g) => s + g.punkte, 0);
  return { score: Math.max(0, Math.min(1, summe)), gruende };
}

const ABKUERZUNGEN = ["bma", "rwa", "rlt", "nea", "usv"];

function gruppenName(schluessel) {
  if (ABKUERZUNGEN.includes(schluessel)) return schluessel.toUpperCase();
  const gruppe = BEGRIFFSGRUPPEN.find((g) => g.schluessel === schluessel);
  return gross(gruppe ? gruppe.begriffe[0] : schluessel);
}

function gross(wort) {
  return wort.charAt(0).toUpperCase() + wort.slice(1);
}

function deutschesDatum(iso) {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
}

// Mängel aus dem Protokolltext: Abschnitt "Mängel:" bzw. Zeilen mit typischen Signalwörtern
export function findeMaengel(text) {
  const zeilen = String(text || "")
    .split(/\r?\n/)
    .map((z) => z.trim());
  const maengel = [];
  let imAbschnitt = false;

  for (const zeile of zeilen) {
    if (/^(festgestellte\s+)?m(ä|ae)ngel(liste)?\s*:?/i.test(zeile)) {
      imAbschnitt = true;
      const rest = zeile.replace(/^(festgestellte\s+)?m(ä|ae)ngel(liste)?\s*:?\s*/i, "");
      if (rest) pruefeUndFuegeHinzu(rest, maengel);
      continue;
    }
    if (imAbschnitt) {
      if (!zeile || /^(bemerkung|ergebnis|unterschrift|prüfer|techniker|fazit|nächste)/i.test(zeile)) {
        imAbschnitt = false;
        continue;
      }
      pruefeUndFuegeHinzu(zeile, maengel);
    } else if (/nicht in ordnung|defekt|ausgefallen|auszutauschen|instandsetzung erforderlich|mangel:/i.test(zeile)) {
      pruefeUndFuegeHinzu(zeile, maengel);
    }
  }
  return [...new Set(maengel)];
}

function pruefeUndFuegeHinzu(zeile, liste) {
  const text = zeile.replace(/^[-•*\d.)\s]+/, "").trim();
  if (text.length < 4) return;
  if (/^(keine|keine mängel|ohne befund|o\.\s?b\.|entfällt|-)\.?$/i.test(text)) return;
  if (/keine (mängel|beanstandungen)/i.test(text)) return;
  liste.push(text);
}

function round(x) {
  return Math.round(x * 100) / 100;
}
