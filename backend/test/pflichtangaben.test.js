import test from "node:test";
import assert from "node:assert/strict";
import { ergaenze, pruefePflichtangaben } from "../controller/lib/pflichtangaben.js";

const DATUM = { datum: "2026-12-07" };
const VOLL = "Prüfbericht Blitzschutz\nPrüfer: M. Schwerer\nErdungswiderstand 2,1 Ohm\nMessgerät: Fluke 1664, kalibriert bis 03/2027\nUnterschrift: M. Schwerer";

test("Vollständiger Bericht mit Messung", () => {
  const p = pruefePflichtangaben(VOLL, DATUM);
  assert.equal(p.vollstaendig, true);
  assert.equal(p.pruefer.wert, "M. Schwerer");
  assert.match(p.messgeraet.wert, /Fluke 1664.*03\/2027/);
});

test("Eine leere Unterschriftszeile zählt nicht, „gez.“ schon", () => {
  const ohne = "Wartungsbericht Aufzug\nTechniker: M. Weber\nUnterschrift: ______________";
  assert.equal(pruefePflichtangaben(ohne, DATUM).unterschrift.ok, false);
  assert.equal(pruefePflichtangaben(ohne, DATUM).pruefer.wert, "M. Weber");
  assert.equal(pruefePflichtangaben("Wartungsbericht Aufzug\nTechniker: M. Weber   Unterschrift: ....\n", DATUM).pruefer.wert, "M. Weber");
  assert.equal(pruefePflichtangaben("Wartungsbericht Aufzug, gez. M. Weber", DATUM).unterschrift.ok, true);
});

test("Das Messgerät ist nur bei Messungen Pflicht, dann aber mit Kalibrierung", () => {
  assert.equal(pruefePflichtangaben("Wartung Lüftung, Filter gewechselt", DATUM).messgeraet.erforderlich, false);
  const p = pruefePflichtangaben("Prüfung nach DGUV Vorschrift 3\nMessgerät: Benning ST 710", DATUM);
  assert.equal(p.messgeraet.erforderlich, true);
  assert.equal(p.messgeraet.ok, false);
});

test("Nicht lesbare Datei: keine Aussage statt Lücke", () => {
  assert.equal(pruefePflichtangaben("", {}).vollstaendig, null);
});

test("Angaben von Claude ergänzen die Regeln, z. B. bei einem Scan", () => {
  const p = pruefePflichtangaben("", { ...DATUM, ki: { pruefer: "T. Albers", unterschrift_vorhanden: true, messgeraet: null } });
  assert.equal(p.vollstaendig, true);
});

test("Nachreichen ergänzt Fehlendes und nimmt nichts weg", () => {
  const ohne = pruefePflichtangaben(VOLL.replace(/\nUnterschrift.*/, ""), DATUM);
  assert.equal(ohne.vollstaendig, false);
  assert.equal(ergaenze(ohne, pruefePflichtangaben("Seite 2 des Berichts\nUnterschrift: M. Schwerer", {})).vollstaendig, true);
  const foto = ergaenze(ohne, pruefePflichtangaben("", {}));
  assert.equal(foto.vollstaendig, true);
  assert.match(foto.unterschrift.wert, /Anhang/);
});
