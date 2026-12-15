import test from "node:test";
import assert from "node:assert/strict";
import { altersklassen, gewerkMatrix, monatsbilanz, objektStand, puenktlichkeit, quoteVor, ueberblick, vergabeGesichert, verlauf } from "../controller/lib/kennzahlen.js";
import { kennzahlen } from "../controller/lib/plan.js";

const HEUTE = "2026-12-12";
const termin = (faellig_am, rest = {}) => ({ status: "offen", art: "wartung", objekt_id: 1, gewerk: "Elektro", zyklus_monate: 12, faellig_am, ...rest });
const bewiesen = (faellig_am, eingang, rest = {}) => termin(faellig_am, { status: "nachgewiesen", nachgewiesen_am: eingang, nachweis_eingang: eingang, ...rest });

test("Quote rückwirkend: ein später eingegangener Nachweis zählt am früheren Stichtag als offen", () => {
  const termine = [bewiesen("2026-09-30", "2026-10-15"), bewiesen("2026-09-30", "2026-09-20")];
  assert.equal(quoteVor(termine, "2026-10-01"), 50);
  assert.equal(quoteVor(termine, "2026-11-01"), 100);
});

test("Verlauf: letzter Punkt gleicht der heutigen Nachweisquote, Monate ohne Fälliges sind null", () => {
  const termine = [bewiesen("2026-10-31", "2026-10-20"), termin("2026-11-30"), termin("2027-01-31")];
  const punkte = verlauf(termine, 6, HEUTE);
  assert.deepEqual(punkte.map((p) => p.monat), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(punkte.map((p) => p.quote), [null, null, null, 100, 50, 50]);
  assert.equal(punkte.at(-1).quote, kennzahlen(termine, HEUTE).nachweisquote);
});

test("Vergabe gesichert rechnet fest mit 6 Monaten und ohne Überfälliges", () => {
  const termine = [termin("2026-11-30"), termin("2027-01-31", { kostenstelle: "KST 1" }), termin("2027-06-12"), termin("2027-06-13")];
  assert.deepEqual(vergabeGesichert(termine, HEUTE), { gesichert: 1, gesamt: 2, prozent: 50 });
  assert.equal(vergabeGesichert([], HEUTE).prozent, null);
});

test("Stand: SV-Prüfung oder niedrige Quote heißt eingreifen, offene Wartung, Vergabe oder Prüffall beobachten", () => {
  const gut = { svUeberfaellig: 0, wartungUeberfaellig: 0, quote: 100, vergabe: { gesichert: 2, gesamt: 2 }, prueffaelle: 0 };
  assert.equal(objektStand(gut), "im_plan");
  assert.equal(objektStand({ ...gut, quote: null }), "im_plan");
  assert.equal(objektStand({ ...gut, svUeberfaellig: 1 }), "eingreifen");
  assert.equal(objektStand({ ...gut, quote: 79 }), "eingreifen");
  assert.equal(objektStand({ ...gut, quote: 79 }, 70), "im_plan");
  for (const abweichung of [{ wartungUeberfaellig: 1 }, { vergabe: { gesichert: 1, gesamt: 2 } }, { prueffaelle: 1 }]) {
    assert.equal(objektStand({ ...gut, ...abweichung }), "beobachten");
  }
});

test("Überblick trennt überfällige SV-Prüfungen von Wartungen und nennt den ältesten Fall", () => {
  const u = ueberblick([termin("2026-10-31", { art: "sv_pruefung" }), termin("2026-11-30", { art: "sv_pruefung", objekt_id: 2 }), termin("2026-11-30")], HEUTE);
  assert.equal(u.svUeberfaellig, 2);
  assert.equal(u.wartungUeberfaellig, 1);
  assert.equal(u.svObjekte, 2);
  assert.equal(u.svAeltesterTage, 42);
});

test("Gewerk-Matrix zählt je Spalte; die Summe passt zu den Zellen", () => {
  const termine = [termin("2026-11-30"), termin("2026-11-30", { objekt_id: 2 }), termin("2027-01-31", { gewerk: "Brandschutz" })];
  const rot = gewerkMatrix(termine, (t) => t.objekt_id, "ueberfaellig", HEUTE);
  assert.deepEqual(rot[0], { gewerk: "Elektro", werte: { 1: 1, 2: 1 }, summe: 2 });
  assert.equal(gewerkMatrix(termine, (t) => t.objekt_id, "nicht_beauftragt", HEUTE)[0].gewerk, "Brandschutz");
});

test("Pünktlichkeit: verspätet eingegangen zählt nicht, die schwächste Firma steht zuerst, Unvergebenes fehlt", () => {
  const a = { nachunternehmer_firma: "A" };
  const b = { nachunternehmer_firma: "B" };
  const firmen = puenktlichkeit(
    [bewiesen("2026-10-31", "2026-10-31", a), bewiesen("2026-11-30", "2026-12-05", b), termin("2026-11-30", b), termin("2026-11-30"), bewiesen("2025-01-31", "2025-03-01", a)],
    HEUTE,
  );
  assert.deepEqual(firmen.map((f) => [f.firma, f.prozent, f.termine, f.ueberfaellig]), [["B", 0, 2, 1], ["A", 100, 1, 0]]);
});

test("Monatsbilanz: je Fälligkeitsmonat fristgerecht, verspätet und fehlend; noch nicht Fälliges zählt nicht", () => {
  const termine = [
    bewiesen("2026-10-10", "2026-10-01"),
    bewiesen("2026-10-20", "2026-11-05"),
    termin("2026-10-25"),
    termin("2026-12-05"),
    termin("2026-12-20"),
    bewiesen("2026-12-28", "2026-12-01"),
  ];
  const bilanz = monatsbilanz(termine, 3, HEUTE);
  assert.deepEqual(bilanz.map((m) => m.monat), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(bilanz[0], { monat: "2026-10", fristgerecht: 1, verspaetet: 1, fehlt: 1 });
  assert.deepEqual(bilanz[1], { monat: "2026-11", fristgerecht: 0, verspaetet: 0, fehlt: 0 });
  assert.deepEqual(bilanz[2], { monat: "2026-12", fristgerecht: 1, verspaetet: 0, fehlt: 1 });
  assert.equal(ueberblick(termine, HEUTE).verspaetet, 1);
});

test("Altersklassen: Grenzen 30 und 90 Tage gehören zur jüngeren Klasse, Nachgewiesenes zählt nicht", () => {
  const termine = [termin("2026-11-12"), termin("2026-11-11"), termin("2026-09-13"), termin("2026-09-12"), bewiesen("2026-01-01", "2026-02-01")];
  assert.deepEqual(altersklassen(termine, HEUTE), { bis30: 1, bis90: 2, ueber90: 1 });
});
