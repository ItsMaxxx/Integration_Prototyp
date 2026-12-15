// Rückblick und Ausblick gegen eine eigene Datenbank im Temp-Ordner
import test, { after, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { monateZwischen, zeitraeumeZwischen, zeitraum } from "../controller/lib/zeitraum.js";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-test-"));
process.env.DB_PATH = path.join(ordner, "test.db");
const { default: db, ...q } = await import("../model/database.js");
const { rueckblick, ausblick } = await import("../model/berichtModel.js");
const nachunternehmer = await import("../model/nachunternehmerModel.js");
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-14T10:00:00") });
after(() => {
  mock.timers.reset();
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

const nl = q.insertEinheit({ typ: "niederlassung", name: "NL", slug: "nl" });
const bereich = q.insertEinheit({ typ: "bereich", parentId: nl, name: "B", slug: "b" });
const objekt = (slug) => q.insertObjekt({ einheitId: bereich, objektleitungId: null, name: slug, slug, adresse: null, auftraggeber: null, planStart: "2026-04-01", portalToken: slug });
const o1 = objekt("o1");
const o2 = objekt("o2");
const anlage = { [o1]: q.insertAnlage({ objektId: o1, bezeichnung: "Aufzug", slug: "aufzug" }), [o2]: q.insertAnlage({ objektId: o2, bezeichnung: "Aufzug", slug: "aufzug" }) };
const position = (objektId, rest) => q.insertPosition({ objektId, anlageId: anlage[objektId], zyklusMonate: 6, gewerk: "Fördertechnik", ...rest });
const firma = q.insertNachunternehmer({ firma: "Aufzug GmbH", telefon: "069 1" });
const wartung = position(o1, { art: "wartung", verantwortung: "extern", nachunternehmerId: firma });
const sv = position(o1, { art: "sv_pruefung", verantwortung: "extern" });

const nachweis = (frist, am) => {
  const termin = q.insertTermin(wartung, frist);
  const p = q.insertProtokoll({ objektId: o1, dateiname: "a.txt", pfad: "a.txt", quelle: "intern" });
  db.prepare("UPDATE protokolle SET eingegangen_am = ? WHERE id = ?").run(`${am} 09:00:00`, p);
  q.setTerminNachgewiesen(termin, p, am);
  return p;
};
nachweis("2026-05-31", "2026-05-20");
const spaeter = nachweis("2026-08-31", "2026-09-10");
q.insertTermin(wartung, "2026-11-30"); // überfällig
q.insertTermin(wartung, "2027-02-28");
q.insertTermin(sv, "2027-03-31");
q.insertTermin(wartung, "2027-05-31");

test("Zeiträume: Monat, Quartal, Jahr", () => {
  assert.deepEqual(zeitraum("2026-q4"), { schluessel: "2026-q4", art: "quartal", von: "2026-10-01", bis: "2026-12-31" });
  assert.deepEqual([zeitraum("2028-02").bis, zeitraum("2026").von, zeitraum("2026").bis], ["2028-02-29", "2026-01-01", "2026-12-31"]);
  for (const falsch of ["2026-13", "2026-q5", "26", "2026-", "", null]) assert.equal(zeitraum(falsch), null);
  assert.deepEqual(monateZwischen("2026-11-30", "2027-01-01"), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(zeitraeumeZwischen("2026-11-30", "2027-01-01").quartal, ["2026-q4", "2027-q1"]);
});

test("Jahresbericht: Summen je Monat und Gewerk ergeben die Gesamtzahlen", () => {
  const { bericht: b } = rueckblick([o1], "2026");
  assert.deepEqual([b.zahlen.termine, b.zahlen.nachgewiesen, b.zahlen.verspaetet, b.zahlen.offen], [3, 2, 1, 1]);
  assert.equal(b.datenAb, "2026-04-01");
  assert.deepEqual([b.jeMonat[0].monat, b.jeMonat.at(-1).monat], ["2026-04", "2026-12"]);
  for (const feld of ["termine", "nachgewiesen", "verspaetet", "offen"]) {
    assert.equal(b.jeMonat.reduce((s, m) => s + m[feld], 0), b.zahlen[feld]);
    assert.equal(b.jeGewerk.reduce((s, g) => s + g[feld], 0), b.zahlen[feld]);
  }
});

test("Quartal und Monat: nur eigene Termine, Älteres als Rückstand, Quote zum Stichtag", () => {
  const q3 = rueckblick([o1], "2026-q3").bericht;
  assert.deepEqual([q3.termine.length, q3.rueckstand.length, q3.quote], [1, 0, 100]);
  assert.equal(rueckblick([o1], "2026-08").bericht.quote, 50, "Ende August fehlte der Nachweis noch");
  const dezember = rueckblick([o1], "2026-12").bericht;
  assert.deepEqual([dezember.termine.length, dezember.rueckstand.length, dezember.laeuft], [0, 1, true]);
  assert.equal(rueckblick([o1]).bericht.zeitraum.schluessel, "2026-11", "Standard ist der letzte volle Monat");
  assert.equal(rueckblick([o1], "2027").success, false);
});

test("Mängel stehen erst ab ihrer Meldung im Bericht und nach dem Abschluss nicht mehr als offen", () => {
  const id = q.insertMangel(spaeter, wartung, "Notruf defekt");
  db.prepare("UPDATE maengel SET erstellt_am = '2026-09-10 10:00:00' WHERE id = ?").run(id);
  const offen = (zeitraum) => rueckblick([o1], zeitraum).bericht.zahlen.maengelOffen;
  assert.deepEqual([offen("2026-08"), offen("2026-09"), offen("2026-11")], [0, 1, 1]);
  db.prepare("UPDATE maengel SET status = 'nachpruefung' WHERE id = ?").run(id);
  q.insertMangelHistorie(id, { status: "nachpruefung" });
  db.prepare("UPDATE maengel_historie SET am = '2026-10-05 10:00:00' WHERE mangel_id = ?").run(id);
  assert.deepEqual([offen("2026-09"), offen("2026-10")], [1, 0]);
  assert.equal(rueckblick([o1], "2026-q4").bericht.maengel[0].abgeschlossen_am, "2026-10-05");
  assert.equal(rueckblick([o1], "2026-11").bericht.maengel.length, 0);
});

test("Ausblick auf das erste Quartal: anstehende Wartungen und SV-Prüfungen", () => {
  const { bericht: b } = ausblick([o1], "2027-q1");
  assert.deepEqual(b.zahlen, { termine: 2, svPruefungen: 1, wartungen: 1, nichtBeauftragt: 1 });
  assert.deepEqual([b.ueberfaellig, b.geplantBis], [1, null]);
  assert.equal(ausblick([o1]).bericht.zeitraum.schluessel, "2027-q1", "Standard ist das nächste Quartal");
  assert.equal(ausblick([o1], "2028").bericht.geplantBis, "2028-03-31");
  assert.equal(ausblick([o1], "2026-11").success, false);
});

test("Bericht über einen Bereich: Summen je Objekt ergeben die Gesamtzahlen, einzeln nur SV-Prüfungen", () => {
  const einheit = q.getAlleEinheiten().find((e) => e.id === bereich);
  const b = rueckblick([o1, o2], "2026", einheit).bericht;
  assert.deepEqual([b.einheit, b.objekt, b.termine, b.ausblick], [{ name: "B", typ: "bereich", objekte: 2 }, undefined, [], []]);
  for (const feld of ["termine", "nachgewiesen", "verspaetet", "offen", "maengelOffen"]) assert.equal(b.jeObjekt.reduce((s, o) => s + o[feld], 0), b.zahlen[feld], feld);
  assert.equal(b.jeObjekt.find((o) => o.name === "o1").quote, rueckblick([o1], "2026").bericht.quote);
  const a = ausblick([o1, o2], "2027-q1", einheit).bericht;
  assert.deepEqual(a.termine.map((t) => [t.objekt, t.art]), [["o1", "sv_pruefung"]]);
  assert.deepEqual(a.jeObjekt.map((o) => [o.name, o.termine]), [["o1", 2], ["o2", 0]]);
});

test("Bericht über eine Niederlassung: Summen je Bereich statt je Objekt", () => {
  const einheit = q.getAlleEinheiten().find((e) => e.id === nl);
  const b = rueckblick([o1, o2], "2026", einheit).bericht;
  assert.deepEqual(b.jeObjekt, []);
  assert.deepEqual(b.jeBereich.map((z) => [z.name, z.objekte, z.termine]), [["B", 2, b.zahlen.termine]]);
  assert.equal(b.jeBereich[0].quote, b.quote);
  const a = ausblick([o1, o2], "2027-q1", einheit).bericht;
  assert.deepEqual(a.jeBereich.map((z) => [z.name, z.termine]), [["B", 2]]);
});

test("Firmen: fremde nur mit Namen, löschen nur ohne Einsatz in anderen Objekten", () => {
  const neu = nachunternehmer.anlegen({ firma: "Neu GmbH" }).id;
  position(o2, { art: "wartung", verantwortung: "extern", nachunternehmerId: firma });
  const fremd = q.insertNachunternehmer({ firma: "Fremd GmbH", telefon: "069 2" });
  position(o2, { art: "wartung", verantwortung: "extern", nachunternehmerId: fremd });

  const liste = nachunternehmer.liste([o1]);
  assert.deepEqual(liste.filter((n) => n.kontakt).map((n) => n.firma), ["Aufzug GmbH", "Neu GmbH"]);
  assert.deepEqual(liste.find((n) => n.id === fremd), { id: fremd, firma: "Fremd GmbH", kontakt: false });
  assert.equal(nachunternehmer.aendern(fremd, { firma: "X" }, [o1]).status, 403);
  assert.equal(nachunternehmer.aendern(firma, { firma: "Aufzug GmbH", telefon: "069 3" }, [o1]).success, true);
  assert.equal(nachunternehmer.loeschen(firma, [o1]).status, 409);
  assert.equal(nachunternehmer.loeschen(neu, [o1]).success, true);
  assert.equal(nachunternehmer.loeschen(999, [o1]).status, 404);
});
