"use strict";

// Fristenlogik v2: Vorwarnzeit, „Jetzt beauftragen“, rollierender Folgetermin, Vorschau, Nachweisquote
import { test } from "node:test";
import assert from "node:assert/strict";
import { ampel, warnBeginn, berechneFaelligkeiten, vorschau, kennzahlen, plusMonate } from "../controller/lib/plan.js";

const svPruefung = (extra = {}) => ({
  id: 1,
  art: "sv_pruefung",
  status: "offen",
  faellig_am: "2027-12-31",
  zyklus_monate: 24,
  vorwarnung_tage: null,
  nachunternehmer_id: null,
  kostenstelle: null,
  ...extra,
});

test("plusMonate begrenzt auf das Monatsende", () => {
  assert.equal(plusMonate("2027-12-31", -9), "2027-03-31");
  assert.equal(plusMonate("2027-11-30", -9), "2027-02-28");
  assert.equal(plusMonate("2026-01-31", 1), "2026-02-28");
});

test("nicht vergebene SV-Prüfung im Dezember wird mit 9 Monaten Vorwarnung Ende März gelb", () => {
  const t = svPruefung();
  assert.equal(warnBeginn(t, 9), "2027-03-31");
  assert.equal(ampel(t, "2027-03-30", 9), "grau");
  assert.equal(ampel(t, "2027-03-31", 9), "gelb");
  assert.equal(ampel(t, "2027-12-31", 9), "gelb");
  assert.equal(ampel(t, "2028-01-01", 9), "rot");
});

test("die persönliche Vorwarnzeit verschiebt den Beginn (6 Monate → Ende Juni)", () => {
  const t = svPruefung();
  assert.equal(ampel(t, "2027-06-29", 6), "grau");
  assert.equal(ampel(t, "2027-06-30", 6), "gelb");
});

test("eine eigene Vorwarnzeit der Anlage hat Vorrang vor der Person", () => {
  const t = svPruefung({ vorwarnung_tage: 60 });
  assert.equal(warnBeginn(t, 9), "2027-11-01");
  assert.equal(ampel(t, "2027-10-31", 9), "grau");
  assert.equal(ampel(t, "2027-11-01", 9), "gelb");
});

test("eine kürzere persönliche Vorwarnzeit für Wartungen gilt nur für Wartungen", () => {
  const vorwarnung = { standard: 9, wartung: 2 };
  assert.equal(warnBeginn(svPruefung(), vorwarnung), "2027-03-31");
  assert.equal(warnBeginn(svPruefung({ art: "wartung" }), vorwarnung), "2027-10-31");
});

test("vergebene Leistungen sind blau (beauftragt), nie gelb, nur rot nach der Frist", () => {
  for (const vergabe of [{ nachunternehmer_id: 3 }, { kostenstelle: "KST 4711" }]) {
    const t = svPruefung(vergabe);
    assert.equal(ampel(t, "2027-01-15", 9), "blau", "auch vor der Vorwarnzeit");
    assert.equal(ampel(t, "2027-12-30", 9), "blau");
    assert.equal(ampel(t, "2028-01-01", 9), "rot");
  }
});

test("kürzerer Turnus als die Vorwarnzeit: Warnung ab der letzten planmäßigen Durchführung", () => {
  const nea = svPruefung({ art: "wartung", zyklus_monate: 1, faellig_am: "2027-01-31" });
  assert.equal(warnBeginn(nea, 9), "2026-12-31");
  assert.equal(ampel(nea, "2026-12-30", 9), "grau");
  assert.equal(ampel(nea, "2026-12-31", 9), "gelb");
});

test("nachgewiesene Termine sind grün", () => {
  assert.equal(ampel(svPruefung({ status: "nachgewiesen", faellig_am: "2020-01-31" }), "2027-01-01", 9), "gruen");
});

test("rollierender Folgetermin: BMA geprüft am 14.03.2026, 36 Monate → 31.03.2029, auch hinter dem Horizont", () => {
  assert.deepEqual(berechneFaelligkeiten("2026-01-01", 36, 0, { letzteDurchfuehrung: "2026-03-14" }), ["2029-03-31"]);
});

test("rollierend im Horizont: halbjährlich ab der letzten Durchführung", () => {
  assert.deepEqual(berechneFaelligkeiten("2026-01-01", 6, 0, { letzteDurchfuehrung: "2025-11-20" }), [
    "2026-05-31",
    "2026-11-30",
    "2027-05-31",
    "2027-11-30",
  ]);
});

test("Planraster deckt 24 Monate ab, der Versatz verteilt Jahreswartungen", () => {
  assert.deepEqual(berechneFaelligkeiten("2026-01-01", 12, 3), ["2026-04-30", "2027-04-30"]);
  assert.equal(berechneFaelligkeiten("2026-01-01", 6, 0).length, 4);
  assert.equal(berechneFaelligkeiten("2026-01-01", 1, 0).length, 24);
  assert.deepEqual(berechneFaelligkeiten("2026-01-01", 36, 14), ["2026-03-31"]);
});

test("Vorschau gruppiert offene Termine nach Monat und Art, ohne Überfälliges und Nachgewiesenes", () => {
  const termine = [
    svPruefung({ id: 1, faellig_am: "2027-01-31" }),
    svPruefung({ id: 2, art: "wartung", faellig_am: "2027-01-31", nachunternehmer_id: 1 }),
    svPruefung({ id: 3, art: "wartung", faellig_am: "2027-03-31" }),
    svPruefung({ id: 4, faellig_am: "2026-11-30" }), // überfällig
    svPruefung({ id: 5, faellig_am: "2027-02-28", status: "nachgewiesen" }),
    svPruefung({ id: 6, faellig_am: "2027-09-30" }), // hinter 6 Monaten
  ];
  const v = vorschau(termine, 6, "2026-12-09", 9);
  assert.deepEqual(
    v.map((m) => m.monat),
    ["2027-01", "2027-03"],
  );
  assert.deepEqual(v[0].anzahl, { wartung: 1, sv_pruefung: 1, sonstiges: 0 });
  assert.deepEqual(
    v[0].termine.map((t) => [t.id, t.ampel]),
    [
      [1, "gelb"],
      [2, "blau"],
    ],
  );
});

test("Nachweisquote = nachgewiesen ÷ (fällig bis heute + nachgewiesen)", () => {
  const termine = [
    svPruefung({ id: 1, faellig_am: "2026-10-31", status: "nachgewiesen" }),
    svPruefung({ id: 2, faellig_am: "2026-11-30", status: "nachgewiesen" }),
    svPruefung({ id: 3, faellig_am: "2026-11-30" }), // rot
    svPruefung({ id: 4, faellig_am: "2027-12-31", nachunternehmer_id: 1 }), // blau, zählt nicht
  ];
  const k = kennzahlen(termine, "2026-12-09", 9);
  assert.equal(k.nachweisquote, 67);
  assert.equal(k.rot, 1);
  assert.equal(k.ampel, "rot");
});
