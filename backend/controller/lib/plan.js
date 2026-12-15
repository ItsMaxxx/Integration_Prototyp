"use strict";

// Termine, Ampel, Vorschau und Kennzahlen.
// Die Ampel wird nie gespeichert, sondern immer aus Status, Frist, Vergabe, Vorwarnzeit und heutigem Datum berechnet.
//
//   grün  nachgewiesen
//   rot   Frist überschritten, kein Nachweis
//   gelb  „Jetzt beauftragen“: Vorwarnzeit läuft und die Leistung ist noch nicht vergeben
//   blau  beauftragt: vergeben (Nachunternehmer oder Kostenstelle), Frist noch nicht erreicht
//   grau  in Zukunft: nicht vergeben, die Vorwarnzeit hat noch nicht begonnen

// Standard-Vorwarnzeit, wenn weder die Anlage noch die Person etwas anderes festlegt (Entscheidung vom 08.12.2026)
export const VORWARNUNG_STANDARD_MONATE = 9;
// Planungshorizont ab Planstart; mindestens der nächste Termin wird immer angelegt
export const HORIZONT_MONATE = 24;

export function heuteIso() {
  return isoDatum(new Date());
}

export function isoDatum(datum) {
  const d = new Date(datum);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseIso(iso) {
  const [j, m, t] = iso.slice(0, 10).split("-").map(Number);
  return new Date(j, m - 1, t);
}

export function tageZwischen(vonIso, bisIso) {
  return Math.round((parseIso(bisIso) - parseIso(vonIso)) / 86400000);
}

export function plusTage(iso, tage) {
  const d = parseIso(iso);
  return isoDatum(new Date(d.getFullYear(), d.getMonth(), d.getDate() + tage));
}

// Monate addieren; der Tag wird auf das Monatsende begrenzt (31.12. − 9 Monate = 31.03., 30.11. − 9 Monate = 28.02.)
export function plusMonate(iso, monate) {
  const d = parseIso(iso);
  const ziel = new Date(d.getFullYear(), d.getMonth() + monate, 1);
  const letzterTag = new Date(ziel.getFullYear(), ziel.getMonth() + 1, 0).getDate();
  return isoDatum(new Date(ziel.getFullYear(), ziel.getMonth(), Math.min(d.getDate(), letzterTag)));
}

// Letzter Tag des Monats (startIso + monate) = Frist
export function monatsende(startIso, monate = 0) {
  const start = parseIso(startIso);
  return isoDatum(new Date(start.getFullYear(), start.getMonth() + monate + 1, 0));
}

// Fälligkeiten einer Position im Planungshorizont.
//   Ohne letzte Durchführung: Planraster ab Planstart; der Versatz verteilt Jahreswartungen über das Jahr.
//   Mit letzter Durchführung: rollierend ab dem tatsächlichen Datum (BMA geprüft 14.03.2026, 36 Monate → 31.03.2029).
// Liegt der nächste Termin hinter dem Horizont, wird er trotzdem angelegt, damit jede Pflicht eine Frist hat.
export function berechneFaelligkeiten(planStart, zyklusMonate, versatz = 0, { letzteDurchfuehrung = null, horizontMonate = HORIZONT_MONATE } = {}) {
  const zyklus = Math.max(1, zyklusMonate || 12);
  const horizontEnde = monatsende(planStart, horizontMonate - 1);
  const termine = [];

  if (letzteDurchfuehrung) {
    let monat = zyklus;
    let frist = monatsende(letzteDurchfuehrung, monat);
    do {
      termine.push(frist);
      monat += zyklus;
      frist = monatsende(letzteDurchfuehrung, monat);
    } while (frist <= horizontEnde);
    return termine;
  }

  const fenster = Math.min(zyklus, 12);
  const offset = versatz % fenster;
  for (let monat = offset; monat < horizontMonate; monat += zyklus) {
    termine.push(monatsende(planStart, monat));
  }
  return termine;
}

// Vergeben = intern mit Kostenstelle oder extern mit Nachunternehmer („Vergabe gesichert“)
export function istVergeben(termin) {
  return Boolean(termin.nachunternehmer_id || termin.nachunternehmer_firma || termin.kostenstelle);
}

// Persönliche Vorwarnzeit: eine Zahl (Monate) oder { standard, wartung } mit optional kürzerer Zeit für Wartungen
export function monateFuer(termin, vorwarnung = VORWARNUNG_STANDARD_MONATE) {
  if (vorwarnung === null || vorwarnung === undefined) return VORWARNUNG_STANDARD_MONATE;
  if (typeof vorwarnung === "number") return vorwarnung;
  if (termin.art === "wartung" && vorwarnung.wartung) return vorwarnung.wartung;
  return vorwarnung.standard ?? VORWARNUNG_STANDARD_MONATE;
}

// Ab wann ein Termin warnt. Vorrang: Vorwarnzeit der Anlage/Leistung, sonst die der Person, sonst 9 Monate.
// Ist der Turnus kürzer als die Vorwarnzeit, beginnt die Warnung mit der letzten planmäßigen Durchführung.
export function warnBeginn(termin, vorwarnung = VORWARNUNG_STANDARD_MONATE) {
  const frist = termin.faellig_am;
  const abTurnus = plusMonate(frist, -Math.max(1, termin.zyklus_monate || 12));
  const abVorwarnung =
    termin.vorwarnung_tage !== null && termin.vorwarnung_tage !== undefined
      ? plusTage(frist, -termin.vorwarnung_tage)
      : plusMonate(frist, -monateFuer(termin, vorwarnung));
  return abVorwarnung > abTurnus ? abVorwarnung : abTurnus;
}

export function ampel(termin, heute = heuteIso(), vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  if (termin.status === "nachgewiesen") return "gruen";
  if (termin.faellig_am < heute) return "rot";
  if (istVergeben(termin)) return "blau";
  if (heute >= warnBeginn(termin, vorwarnungMonate)) return "gelb";
  return "grau";
}

export function mitAmpel(termine, heute = heuteIso(), vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  return termine.map((t) => ({
    ...t,
    ampel: ampel(t, heute, vorwarnungMonate),
    vergeben: istVergeben(t),
    rest_tage: tageZwischen(heute, t.faellig_am),
    warn_ab: t.status === "nachgewiesen" ? null : warnBeginn(t, vorwarnungMonate),
  }));
}

// Offene Termine der nächsten `monate` Monate, gruppiert nach Monat und Art (Überfälliges gehört nicht dazu)
export function vorschau(termine, monate, heute = heuteIso(), vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  const bis = plusMonate(heute, monate);
  const monatsweise = new Map();
  for (const t of mitAmpel(termine, heute, vorwarnungMonate)) {
    if (t.status !== "offen" || t.faellig_am < heute || t.faellig_am > bis) continue;
    const monat = t.faellig_am.slice(0, 7);
    if (!monatsweise.has(monat)) {
      monatsweise.set(monat, { monat, anzahl: { wartung: 0, sv_pruefung: 0, sonstiges: 0 }, termine: [] });
    }
    const eintrag = monatsweise.get(monat);
    const art = t.art in eintrag.anzahl ? t.art : "sonstiges";
    eintrag.anzahl[art]++;
    eintrag.termine.push(t);
  }
  return [...monatsweise.values()]
    .sort((a, b) => a.monat.localeCompare(b.monat))
    .map((e) => ({ ...e, termine: e.termine.sort((a, b) => a.faellig_am.localeCompare(b.faellig_am)) }));
}

// Nachweisquote = nachgewiesen ÷ (bis heute fällig ∪ bereits nachgewiesen)
export function kennzahlen(termine, heute = heuteIso(), vorwarnungMonate = VORWARNUNG_STANDARD_MONATE) {
  const zaehler = { gruen: 0, gelb: 0, rot: 0, blau: 0, grau: 0 };
  let relevant = 0;
  let nachgewiesen = 0;
  for (const t of termine) {
    const farbe = ampel(t, heute, vorwarnungMonate);
    zaehler[farbe]++;
    if (t.status === "nachgewiesen") {
      nachgewiesen++;
      relevant++;
    } else if (farbe === "rot") {
      relevant++;
    }
  }
  const nachweisquote = relevant === 0 ? 100 : Math.round((nachgewiesen / relevant) * 100);
  let gesamtAmpel = "gruen";
  if (zaehler.rot > 0) gesamtAmpel = "rot";
  else if (zaehler.gelb > 0) gesamtAmpel = "gelb";
  return { ...zaehler, gesamt: termine.length, nachweisquote, ampel: gesamtAmpel };
}
