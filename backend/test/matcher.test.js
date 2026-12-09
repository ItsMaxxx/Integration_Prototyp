"use strict";

// Proof-Engine v2 mit den Beispielprotokollen: Equipment-Nr., Art-Signal, Begründungen, Schwellen unverändert
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { analysiereText, ordneZu } from "../controller/lib/matcher.js";
import { vervollstaendige } from "../controller/lib/lvParser.js";
import { extrahiereText } from "../controller/lib/textExtract.js";
import { monatsende } from "../controller/lib/plan.js";
import { LV_POSITIONEN, ANLAGEN_STAMMDATEN } from "../scripts/demo-daten.js";

const beispiele = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../BeispielProtokolle");
const lies = (datei) => fs.readFileSync(path.join(beispiele, datei), "utf8");

// Offene Termine des Bürohauses; alle mit Frist im Monat des Berichts, damit nur die Inhalte entscheiden
function termineFuer(analyse) {
  const frist = monatsende(analyse.datum);
  return LV_POSITIONEN.map((roh, i) => {
    const p = vervollstaendige(roh);
    return {
      id: 100 + i,
      position_id: i + 1,
      pos_nr: p.posNr,
      anlage: p.anlage,
      art: p.art,
      leistung: p.leistung,
      norm: p.norm,
      zyklus_monate: p.zyklusMonate,
      stichworte: p.stichworte,
      equipment_nr: ANLAGEN_STAMMDATEN[p.anlage]?.equipmentNr ?? null,
      faellig_am: frist,
    };
  });
}

function ordne(text) {
  const analyse = analysiereText(text);
  const termine = termineFuer(analyse);
  const ergebnis = ordneZu(analyse, termine);
  const posNr = (id) => termine.find((t) => t.id === id)?.pos_nr ?? null;
  return { analyse, ergebnis, posNr };
}

test("RLT-Bericht ohne Merkmale bleibt ein Prüffall mit Nord und Süd als Vorschlag", () => {
  const { ergebnis, posNr } = ordne(lies("protokoll-rlt-mehrdeutig.txt"));
  assert.equal(ergebnis.zuordnung, "pruefen");
  assert.deepEqual(ergebnis.vorschlaege.slice(0, 2).map((v) => posNr(v.termin_id)).sort(), ["3.1", "3.2"]);
  for (const v of ergebnis.vorschlaege.slice(0, 2)) {
    assert.ok(v.gruende.some((g) => g.merkmal === "anlage"), "Begründung nennt die Anlage");
  }
});

test("RLT-Bericht mit Equipment-Nr. wird „sicher“ der RLT Nord zugeordnet (AP3)", () => {
  const { ergebnis, posNr } = ordne(lies("protokoll-rlt-equipment.txt"));
  assert.equal(ergebnis.zuordnung, "auto");
  assert.equal(posNr(ergebnis.terminId), "3.1");
  const gruende = ergebnis.vorschlaege[0].gruende;
  assert.ok(gruende.some((g) => g.merkmal === "equipment" && g.punkte === 0.6));
  assert.ok(gruende.some((g) => g.merkmal === "art" && g.punkte > 0), "Wartungsbericht passt zur Wartung");
});

test("Aufzug: gleiche Anlage, das Art-Signal trennt Wartung von Hauptprüfung", () => {
  const wartung = [
    "Wartungsprotokoll Aufzugsanlage",
    "Objekt: Bürohaus Mainzer Landstraße",
    "Equipment-Nr.: AZ 0417",
    "Wartungsdatum: 26.11.2026",
    "Durchgeführte Arbeiten: Tragmittel und Bremse geprüft, Schmierung.",
  ].join("\n");
  const w = ordne(wartung);
  assert.equal(w.analyse.art, "wartung");
  assert.equal(w.ergebnis.zuordnung, "auto");
  assert.equal(w.posNr(w.ergebnis.terminId), "1.1");

  const hauptpruefung = [
    "Prüfbescheinigung Hauptprüfung nach BetrSichV",
    "Zugelassene Überwachungsstelle (ZÜS)",
    "Anlage: Personenaufzug, Equipment-Nr. AZ-0417",
    "Prüfdatum: 26.11.2026",
    "Ergebnis: keine Mängel",
  ].join("\n");
  const h = ordne(hauptpruefung);
  assert.equal(h.analyse.art, "sv_pruefung");
  assert.equal(h.ergebnis.zuordnung, "auto");
  assert.equal(h.posNr(h.ergebnis.terminId), "1.2");
  const gegenprobe = h.ergebnis.vorschlaege.find((v) => h.posNr(v.termin_id) === "1.1");
  assert.ok(gegenprobe.gruende.some((g) => g.merkmal === "art" && g.punkte < 0), "Wartung bekommt Abzug");
});

test("Aufzugsprotokoll (PDF) wird über die Positionsnummer automatisch zugeordnet", async () => {
  const text = await extrahiereText(path.join(beispiele, "protokoll-aufzug.pdf"));
  const { ergebnis, posNr } = ordne(text);
  assert.equal(ergebnis.zuordnung, "auto");
  assert.equal(posNr(ergebnis.terminId), "1.1");
});

test("Bericht ohne Bezug zum Objekt bleibt ohne Vorschlag", () => {
  const { ergebnis } = ordne(lies("protokoll-unbekannt.txt"));
  assert.equal(ergebnis.zuordnung, "pruefen");
  assert.equal(ergebnis.vorschlaege.length, 0);
});
