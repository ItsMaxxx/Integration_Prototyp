// Niederlassung: reine Kennzahlfunktionen und ein Objekt ohne Plan gegen eine eigene Temp-DB.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-nl-"));
process.env.DB_PATH = path.join(ordner, "test.db");
process.env.UPLOAD_DIR = path.join(ordner, "uploads");
process.env.DEMO_EMAIL = "demo@test.example";
process.env.DEMO_PASSWORT = "nur-im-test";
const { default: db, ...q } = await import("../model/database.js");
const { seedDemoBenutzer, seedDemoRollen } = await import("../model/authModel.js");
const { seedDemo } = await import("../scripts/seed.js");
const { cockpit, entscheidungenSumme } = await import("../model/cockpitModel.js");
const { objekteUnter } = await import("../model/zugriffModel.js");
const k = await import("../controller/lib/kennzahlen.js");
after(() => {
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

const voll = { svUeberfaellig: 0, wartungUeberfaellig: 0, quote: 100, vergabe: { gesichert: 1, gesamt: 1 }, prueffaelle: 0 };

test("objektStand: ohne Plan hat Vorrang vor allem", () => {
  assert.equal(k.objektStand({ ...voll, ohnePlan: true, svUeberfaellig: 3, quote: 10 }), "ohne_plan");
  assert.equal(k.objektStand({ ...voll, svUeberfaellig: 1 }), "eingreifen");
  assert.equal(k.objektStand(voll), "im_plan");
});

test("monateUnter: null-Monate zählen nicht", () => {
  const ziele = { zielQuote: 95, eingreifenUnter: 80 };
  const termine = [];
  const r = k.monateUnter(termine, ziele, 6, "2026-12-15");
  assert.equal(r.monate, 6);
  assert.equal(r.unterZiel, 0);
  assert.equal(r.unterGrenze, 0);
  // ein überfälliger, nie nachgewiesener Termin liegt unter Ziel und Grenze
  const t = [{ faellig_am: "2026-10-01", status: "offen", nachweis_eingang: null }];
  const m = k.monateUnter(t, ziele, 6, "2026-12-15");
  assert.ok(m.unterZiel >= 1 && m.unterZiel <= 6);
  assert.ok(m.unterGrenze <= m.unterZiel);
});

test("bereichGruende: jeder Grund einzeln", () => {
  const ok = { quote: 99, unterZiel: 0, svUeber90: 0, entscheidungenLange: 0, ohneBereichsleitung: false, ohneObjektleitung: 0, ohnePlan: 0 };
  assert.deepEqual(k.bereichGruende(ok, 80), []);
  assert.deepEqual(k.bereichGruende({ ...ok, quote: 70 }, 80), ["quote"]);
  assert.deepEqual(k.bereichGruende({ ...ok, unterZiel: k.DAUER_MONATE }, 80), ["dauer"]);
  assert.deepEqual(k.bereichGruende({ ...ok, unterZiel: k.DAUER_MONATE - 1 }, 80), []);
  assert.deepEqual(k.bereichGruende({ ...ok, quote: 70, unterZiel: 6 }, 80), ["quote"]);
  assert.deepEqual(k.bereichGruende({ ...ok, svUeber90: 1 }, 80), ["sv"]);
  assert.deepEqual(k.bereichGruende({ ...ok, entscheidungenLange: 1 }, 80), ["entscheidung"]);
  assert.deepEqual(k.bereichGruende({ ...ok, ohneBereichsleitung: true }, 80), ["zustaendigkeit"]);
  assert.deepEqual(k.bereichGruende({ ...ok, ohneObjektleitung: 1 }, 80), ["zustaendigkeit"]);
  assert.deepEqual(k.bereichGruende({ ...ok, ohnePlan: 1 }, 80), ["zustaendigkeit"]);
  assert.deepEqual(k.bereichGruende({ ...ok, quote: null }, 80), []);
});

test("puenktlichkeit: bereiche mit und ohne bereichVon", () => {
  const heute = "2026-12-15";
  const t = (id, bereich, firma) => ({ faellig_am: "2026-10-01", status: "offen", nachunternehmer_firma: firma, nachunternehmer_id: 1, objekt_id: bereich, id });
  const termine = [t(1, "a", "F"), t(2, "b", "F"), t(3, "b", "G")];
  const mit = k.puenktlichkeit(termine, heute, (x) => x.objekt_id);
  assert.equal(mit.find((f) => f.firma === "F").bereiche, 2);
  assert.equal(mit.find((f) => f.firma === "G").bereiche, 1);
  assert.equal(k.puenktlichkeit(termine, heute)[0].bereiche, null);
});

test("entscheidungenSumme: lange zählt nur über 14 Tage", () => {
  const s = entscheidungenSumme([
    { art: "freigabe", wartetTage: 14, betrag: 100, offen: true },
    { art: "freigabe", wartetTage: 15, betrag: 200, offen: true },
    { art: "prueffall", tage: 20, offen: true },
    { art: "sv", tage: 400, offen: true },
  ]);
  assert.equal(s.lange, 2);
  assert.equal(s.freigabeSumme, 300);
  assert.equal(s.aeltesterTage, 20);
  assert.equal(s.gesamt, 4);
});

test("Objekt ohne LV: Stand ohne_plan und Grund zustaendigkeit", () => {
  seedDemoBenutzer();
  seedDemo();
  seedDemoRollen();
  const niederlassung = q.getAlleEinheiten().find((e) => e.typ === "niederlassung");
  const bereich = q.getAlleEinheiten().find((e) => e.typ === "bereich");
  const id = q.insertObjekt({ einheitId: bereich.id, objektleitungId: null, name: "Leerobjekt", slug: "leerobjekt", adresse: "Teststr. 1", auftraggeber: "X", planStart: "2026-01-01", portalToken: "t".repeat(32) });
  const u = cockpit(niederlassung, objekteUnter(niederlassung.id));
  assert.equal(u.objekte.find((o) => o.id === id).stand, "ohne_plan");
  const b = u.bereiche.find((x) => x.id === bereich.id);
  assert.ok(b.stand.ohne_plan >= 1);
  assert.ok(b.zustaendigkeit.ohnePlan >= 1);
  assert.ok(b.gruende.includes("zustaendigkeit"));
});
