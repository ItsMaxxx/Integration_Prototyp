// Sicherheitsprüfung vom 15.12.2026: Dateityp beim Ausliefern, Vergabe fremder Firmen, Upload-Seite nur für eigene
// Leistungen, Rollen bei Firmenstammdaten, Laufzeit präparierter Berichte, Verlauf der Angebotssumme.
// Eigene Datenbank im Temp-Ordner.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-test-"));
process.env.DB_PATH = path.join(ordner, "test.db");
delete process.env.ANTHROPIC_API_KEY;
const { default: db, ...q } = await import("../model/database.js");
const { dateiTyp } = await import("../controller/lib/dateityp.js");
const protokollModel = await import("../model/protokollModel.js");
const nachunternehmerModel = await import("../model/nachunternehmerModel.js");
const lvModel = await import("../model/lvModel.js");
const portal = await import("../model/portalModel.js");
const mangelModel = await import("../model/mangelModel.js");
const { requireNichtNiederlassung } = await import("../controller/middleware/zugriff.js");
const { pruefePflichtangaben } = await import("../controller/lib/pflichtangaben.js");
const { analysiereText } = await import("../controller/lib/matcher.js");
const { zyklusInMonate } = await import("../controller/lib/fachbegriffe.js");
after(() => {
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

const bereich = q.insertEinheit({ typ: "bereich", name: "B", slug: "b" });
const objekt = (slug) => q.insertObjekt({ einheitId: bereich, objektleitungId: null, name: slug, slug, adresse: null, auftraggeber: null, planStart: "2026-01-01", portalToken: slug });
const o1 = objekt("o1");
const o2 = objekt("o2");
const aufzugFirma = Number(q.insertNachunternehmer({ firma: "Aufzug AG" }));
const elektroFirma = Number(q.insertNachunternehmer({ firma: "Elektro GmbH" }));
const fremdeFirma = Number(q.insertNachunternehmer({ firma: "Fremd KG", email: "geheim@fremd.example", konditionen: "Rabatt 30 %" }));
const neueFirma = Number(q.insertNachunternehmer({ firma: "Neu GmbH" }));

// Objekt 1: Aufzug (Aufzug AG) und Unterverteilung (Elektro GmbH); Objekt 2: eine Leistung der Fremd KG
function leistung(objektId, { bezeichnung, slug, equipmentNr, posNr, nachunternehmerId }) {
  const anlageId = q.insertAnlage({ objektId, bezeichnung, slug, equipmentNr });
  const positionId = q.insertPosition({ objektId, anlageId, posNr, art: "wartung", leistung: "Wartung", zyklusMonate: 12, verantwortung: "extern", nachunternehmerId });
  return { positionId, terminId: Number(q.insertTermin(positionId, "2026-03-31")) };
}
const aufzug = leistung(o1, { bezeichnung: "Aufzug", slug: "aufzug", equipmentNr: "AZ-0417", posNr: "1.1", nachunternehmerId: aufzugFirma });
leistung(o1, { bezeichnung: "Unterverteilung", slug: "uv", equipmentNr: "UV-0001", posNr: "2.1", nachunternehmerId: elektroFirma });
leistung(o2, { bezeichnung: "Tor", slug: "tor", equipmentNr: "TO-0009", posNr: "1.1", nachunternehmerId: fremdeFirma });

let laufend = 0;
function bericht(inhalt, endung = ".txt") {
  const pfad = path.join(ordner, `bericht-${++laufend}${endung}`);
  fs.writeFileSync(pfad, inhalt);
  return { path: pfad, originalname: `bericht${endung}`, mimetype: "text/html" };
}
const AUFZUG_BERICHT = "Wartungsprotokoll Aufzug\nEquipment-Nr. AZ-0417\nLV-Pos. 1.1\nDatum: 20.03.2026\nPrüfer: M. Weber\nUnterschrift: M. Weber\n";

test("Dateityp folgt der Endung, nicht der Angabe des Absenders", async () => {
  assert.equal(dateiTyp("/x/bericht.txt"), "text/plain; charset=utf-8");
  assert.equal(dateiTyp("/x/scan.PNG"), "image/png");
  assert.equal(dateiTyp("/x/seite.html"), "application/octet-stream");
  assert.equal(dateiTyp("/x/ohne-endung"), "application/octet-stream");
  // Der Absender behauptet text/html; gespeichert wird der Typ der Endung
  const r = await protokollModel.verarbeite({ objektId: o1, datei: bericht("<script>alert(1)</script>"), quelle: "intern" });
  assert.equal(q.getProtokollById(r.protokoll.id).mimetype, "text/plain; charset=utf-8");
  protokollModel.aufheben(r.protokoll.id);
  q.deleteProtokoll(r.protokoll.id);
});

test("Fremde Firmen lassen sich weder an Leistungen hängen noch mit einem Zugangscode versehen", () => {
  assert.equal(nachunternehmerModel.darfZuweisen(aufzugFirma, [o1]), true);
  assert.equal(nachunternehmerModel.darfZuweisen(neueFirma, [o1]), true, "neu angelegte Firmen sind wählbar");
  assert.equal(nachunternehmerModel.darfZuweisen(fremdeFirma, [o1]), false);
  assert.equal(nachunternehmerModel.darfZuweisen(9999, [o1]), false);
  // Kontakte der fremden Firma bleiben verborgen
  assert.deepEqual(nachunternehmerModel.liste([o1]).find((n) => n.id === fremdeFirma), { id: fremdeFirma, firma: "Fremd KG", kontakt: false });

  const lv = lvModel.uebernehmen(o1, null, [{ anlage: "Pumpe", leistung: "Wartung", nachunternehmerId: fremdeFirma }], [o1]);
  assert.equal(lv.success, false);
  assert.equal(nachunternehmerModel.liste([o1]).find((n) => n.id === fremdeFirma).kontakt, false);

  assert.equal(portal.vergib(o1, fremdeFirma, null, [o1]).status, 403);
  assert.equal(portal.vergib(o1, aufzugFirma, null, [o1]).success, true);
});

test("LV übernehmen: fremdes LV, ungültige Zyklen und Daten, zu viele Leistungen", () => {
  const fremdesLv = Number(q.insertLvDokument({ objektId: o2, dateiname: "lv.csv", pfad: "x", methode: "regel" }));
  assert.equal(lvModel.uebernehmen(o1, fremdesLv, [{ anlage: "Pumpe" }], [o1]).success, false);
  assert.equal(lvModel.uebernehmen(o1, null, Array.from({ length: 501 }, () => ({ anlage: "Pumpe" })), [o1]).success, false);

  const vorher = q.getPositionenByObjekt(o1).length;
  const r = lvModel.uebernehmen(o1, null, [{ anlage: "Pumpe", zyklusMonate: "abc", letzteDurchfuehrungAm: "2026-02-31" }, { anlage: "Lüfter", zyklusMonate: 1e20 }], [o1]);
  assert.equal(r.success, true);
  const neu = q.getPositionenByObjekt(o1).slice(vorher);
  assert.deepEqual(neu.map((p) => p.zyklus_monate), [12, 12]);
  for (const t of q.getTermineByObjekt(o1)) assert.match(t.faellig_am, /^\d{4}-\d{2}-\d{2}$/);
});

test("Upload-Seite: eine Firma weist nur ihre eigenen Leistungen automatisch nach", async () => {
  // Die Elektro GmbH schickt einen Bericht, der genau auf den Aufzug passt: Prüffall statt Nachweis
  const fremd = await protokollModel.verarbeite({ objektId: o1, datei: bericht(AUFZUG_BERICHT), quelle: "portal", absender: "Elektro GmbH", nachunternehmerId: elektroFirma });
  assert.equal(fremd.protokoll.zuordnung, "pruefen");
  assert.equal(q.getTerminById(aufzug.terminId).status, "offen");
  const grund = fremd.protokoll.vorschlaege[0].gruende.find((g) => g.merkmal === "firma");
  assert.match(grund.text, /an Aufzug AG vergeben, der Bericht kam von Elektro GmbH/);

  // Derselbe Bericht von der Aufzug AG wird wie bisher automatisch zugeordnet
  const eigen = await protokollModel.verarbeite({ objektId: o1, datei: bericht(AUFZUG_BERICHT), quelle: "portal", absender: "Aufzug AG", nachunternehmerId: aufzugFirma });
  assert.equal(eigen.protokoll.zuordnung, "auto");
  assert.equal(q.getTerminById(aufzug.terminId).status, "nachgewiesen");
  assert.equal(eigen.protokoll.vorschlaege[0].gruende.some((g) => g.merkmal === "firma"), false);
  for (const p of [fremd, eigen]) {
    protokollModel.aufheben(p.protokoll.id);
    q.deleteProtokoll(p.protokoll.id);
  }
});

test("Firmenstammdaten: die Niederlassung darf nicht schreiben", () => {
  const antwort = () => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json() { return this; } };
    return res;
  };
  let weiter = false;
  const nl = antwort();
  requireNichtNiederlassung({ session: { user: { rolle: "niederlassungsleitung" } } }, nl, () => (weiter = true));
  assert.equal(nl.code, 403);
  assert.equal(weiter, false);
  for (const rolle of ["objektleitung", "bereichsleitung"]) {
    weiter = false;
    requireNichtNiederlassung({ session: { user: { rolle } } }, antwort(), () => (weiter = true));
    assert.equal(weiter, true, rolle);
  }
  // Nur Text, gekürzt; Felder ohne Bedeutung werden ignoriert
  const r = nachunternehmerModel.anlegen({ firma: "  Test GmbH  ", email: { $gt: "" }, konditionen: "x".repeat(900) });
  assert.equal(r.success, true);
  const firma = q.getNachunternehmerMitEinsatz(null).find((n) => n.id === Number(r.id));
  assert.equal(firma.firma, "Test GmbH");
  assert.equal(firma.email, null);
  assert.equal(firma.konditionen.length, 500);
  assert.equal(nachunternehmerModel.anlegen({ firma: 42 }).success, true);
  assert.equal(nachunternehmerModel.anlegen({ firma: ["x"] }).success, false);
});

test("Präparierte Berichte blockieren den Server nicht (ReDoS)", () => {
  const schnell = (name, f) => {
    const start = performance.now();
    f();
    const dauer = performance.now() - start;
    assert.ok(dauer < 500, `${name}: ${Math.round(dauer)} ms`);
  };
  schnell("kalibrier", () => pruefePflichtangaben("kalibrier".repeat(3000)));
  schnell("signatur", () => pruefePflichtangaben("signatur".repeat(80000)));
  schnell("messgerät", () => pruefePflichtangaben("messgerät".repeat(80000)));
  schnell("prüfer und Leerzeichen", () => pruefePflichtangaben(`prüfer${" ".repeat(50)}`.repeat(5000)));
  schnell("pos und Leerzeichen", () => analysiereText(`pos${" ".repeat(20000)}x`));
  schnell("Ziffernkette im Zyklus", () => zyklusInMonate(`${"1".repeat(40000)}x`));
  // Erkennung unverändert, auch wenn der Wert in der nächsten Zeile steht
  const p = pruefePflichtangaben("Prüfer:\n  M. Weber\nUnterschrift:\nM. Weber\nMessgerät: Fluke 1664, kalibriert 03/2026\nIsolationswiderstand");
  assert.equal(p.pruefer.wert, "M. Weber");
  assert.equal(p.unterschrift.wert, "M. Weber");
  assert.equal(p.messgeraet.ok, true);
  assert.deepEqual(analysiereText("Pos. Nr.: 2.1 sowie Position 3.4 und LV-Pos 7.2").posNrs, ["2.1", "3.4", "7.2"]);
});

test("Angebotssumme: jede Änderung steht im Verlauf, unsinnige Werte werden abgewiesen", () => {
  const benutzer = { id: Number(q.insertBenutzer({ email: "ol@test.de", passwortHash: "x:y", name: "OL" })) };
  const protokollId = Number(q.insertProtokoll({ objektId: o1, dateiname: "b.txt", pfad: "x", mimetype: "text/plain", text: "", quelle: "intern" }));
  const id = Number(q.insertMangel(protokollId, aufzug.positionId, "Tür schließt nicht"));
  assert.equal(mangelModel.aendere(id, { angebotEur: 9000 }, benutzer).success, true);
  assert.equal(mangelModel.aendere(id, { angebotEur: 10 }, benutzer).success, true);
  const notizen = q.getMangelHistorie(id).map((h) => h.notiz).join(" | ");
  assert.match(notizen, /Angebotssumme ohne Betrag → 9\.000 €/);
  assert.match(notizen, /Angebotssumme 9\.000 € → 10 €/);
  for (const angebotEur of ["1e999", -5, "abc"]) assert.equal(mangelModel.aendere(id, { angebotEur }, benutzer).success, false, String(angebotEur));
  for (const frist of ["2026-02-31", ["2026-01-01"], "31.01.2026"]) assert.equal(mangelModel.aendere(id, { frist }, benutzer).success, false, String(frist));
  assert.equal(mangelModel.aendere(id, { frist: "2026-02-28" }, benutzer).success, true);
});

test("Eine Firma, die nur einen Zugangscode in einem fremden Objekt hat, ist dort nicht änderbar", () => {
  const nurCode = Number(q.insertNachunternehmer({ firma: "Nur Code GmbH", email: "kontakt@code.example" }));
  assert.equal(nachunternehmerModel.darfZuweisen(nurCode, [o2]), true, "vor dem Code: neu, also wählbar");
  assert.equal(portal.vergib(o2, nurCode, null, [o2]).success, true);
  // Für Objekt 1 ist sie jetzt fremd: kein Kontakt, keine Zuweisung, kein Ändern oder Löschen
  assert.equal(nachunternehmerModel.liste([o1]).find((n) => n.id === nurCode).kontakt, false);
  assert.equal(nachunternehmerModel.darfZuweisen(nurCode, [o1]), false);
  assert.equal(nachunternehmerModel.aendern(nurCode, { firma: "Übernommen" }, [o1]).status, 403);
  assert.equal(nachunternehmerModel.loeschen(nurCode, [o1]).status, 403);
  // Für Objekt 2 bleibt sie sichtbar; Leistungen zählen nur Leistungen, nicht Codes
  const eigen = nachunternehmerModel.liste([o2]).find((n) => n.id === nurCode);
  assert.equal(eigen.kontakt, true);
  assert.equal(eigen.leistungen, 0);
  assert.equal(eigen.auchAnderswo, false);
});

test("Nachreichen gilt nach der Firmen-ID, nicht nach dem Namen", async () => {
  const zwilling = Number(q.insertNachunternehmer({ firma: "Aufzug AG" }));
  const r = await protokollModel.verarbeite({ objektId: o1, datei: bericht("Wartung"), quelle: "portal", absender: "Aufzug AG", nachunternehmerId: aufzugFirma });
  assert.equal(q.getPortalEinsender(r.protokoll.id), aufzugFirma);
  assert.notEqual(q.getPortalEinsender(r.protokoll.id), zwilling);
  const intern = await protokollModel.verarbeite({ objektId: o1, datei: bericht("Wartung"), quelle: "intern" });
  assert.equal(q.getPortalEinsender(intern.protokoll.id), null);
  for (const p of [r, intern]) q.deleteProtokoll(p.protokoll.id);
});
