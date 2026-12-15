"use strict";

// LV-Import v2: Art je Leistung und Vorschlag, welche Positionen eine Anlage bilden
import { test } from "node:test";
import assert from "node:assert/strict";
import { vervollstaendige, gruppiereAnlagen } from "../controller/lib/lvParser.js";
import { LV_POSITIONEN } from "../scripts/demo-daten.js";

const positionen = LV_POSITIONEN.map((p) => vervollstaendige(p));
const nachPos = (nr) => positionen.find((p) => p.posNr === nr);

test("die Art wird aus der Leistung abgeleitet", () => {
  assert.equal(nachPos("1.1").art, "wartung");
  assert.equal(nachPos("1.2").art, "sv_pruefung"); // Hauptprüfung durch Überwachungsstelle
  assert.equal(nachPos("2.3").art, "sv_pruefung"); // Instandhaltungsprüfung
  assert.equal(nachPos("2.4").art, "wartung"); // Funktionsprüfung
  assert.equal(nachPos("2.5").art, "sv_pruefung"); // Prüfsachverständiger
  assert.equal(nachPos("6.1").art, "sv_pruefung"); // Sachkundigenprüfung
  assert.equal(nachPos("4.2").art, "sonstiges"); // Legionellenuntersuchung
});

test("eine vorgegebene Art bleibt erhalten", () => {
  assert.equal(vervollstaendige({ anlage: "Aufzug", leistung: "Wartung", art: "sv_pruefung" }).art, "sv_pruefung");
});

test("Aufzug und BMA werden je eine Anlage mit zwei Leistungen, RLT Nord und Süd bleiben getrennt", () => {
  const gruppen = gruppiereAnlagen(positionen);
  assert.equal(gruppen.length, positionen.length - 2);
  const posNrs = (name) => gruppen.find((g) => g.bezeichnung === name).positionen.map((i) => positionen[i].posNr);
  assert.deepEqual(posNrs("Personenaufzug Haupttreppenhaus"), ["1.1", "1.2"]);
  assert.deepEqual(posNrs("Brandmeldeanlage (BMA)"), ["2.1", "2.5"]);
  assert.deepEqual(posNrs("RLT-Anlage Bürotrakt Nord"), ["3.1"]);
  assert.deepEqual(posNrs("RLT-Anlage Bürotrakt Süd"), ["3.2"]);
});

test("Schreibweise und Klammerzusatz spielen beim Zusammenfassen keine Rolle", () => {
  const gruppen = gruppiereAnlagen([
    { anlage: "Brandmeldeanlage (BMA)" },
    { anlage: "brandmeldeanlage" },
    { anlage: "Brandmeldeanlage, " },
  ]);
  assert.equal(gruppen.length, 1);
});

test("anlageGruppe trennt gleichnamige Anlagen (zwei Aufzüge mit gleichem Namen)", () => {
  const gruppen = gruppiereAnlagen([
    { anlage: "Personenaufzug", anlageGruppe: "a" },
    { anlage: "Personenaufzug", anlageGruppe: "b" },
    { anlage: "Personenaufzug", anlageGruppe: "a" },
  ]);
  assert.deepEqual(
    gruppen.map((g) => g.positionen),
    [[0, 2], [1]],
  );
});
