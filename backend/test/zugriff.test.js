// Sichtbarkeit je Rolle gegen eine eigene Datenbank im Temp-Ordner
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-test-"));
process.env.DB_PATH = path.join(ordner, "test.db");
const { default: db, ...q } = await import("../model/database.js");
const zugriff = await import("../model/zugriffModel.js");
const { aufloesen } = await import("../model/adresseModel.js");
const mangelModel = await import("../model/mangelModel.js");
after(() => {
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

const nl = q.insertEinheit({ typ: "niederlassung", name: "NL", slug: "nl", freigabeGrenzeEur: 3000 });
const nord = q.insertEinheit({ typ: "bereich", parentId: nl, name: "Nord", slug: "nord" });
const sued = q.insertEinheit({ typ: "bereich", parentId: nl, name: "Süd", slug: "sued", zielQuote: 90 });
const anna = q.insertBenutzer({ email: "anna@test.example", passwortHash: "x", name: "Anna" });
const objekt = (einheitId, slug, objektleitungId) =>
  q.insertObjekt({ einheitId, objektleitungId, name: slug, slug, adresse: null, auftraggeber: null, planStart: "2026-01-01", portalToken: slug });
const o1 = objekt(nord, "o1", anna);
const o2 = objekt(nord, "o2", null);
const o3 = objekt(sued, "o3", anna);

const LEITUNG_NL = { id: 90, rolle: "niederlassungsleitung", einheitId: nl };
const LEITUNG_NORD = { id: 91, rolle: "bereichsleitung", einheitId: nord };
const ANNA = { id: anna, rolle: "objektleitung", einheitId: null };

test("Jede Rolle sieht genau ihre Objekte", () => {
  assert.deepEqual(zugriff.sichtbareObjekte(LEITUNG_NL).sort(), [o1, o2, o3]);
  assert.deepEqual(zugriff.sichtbareObjekte(LEITUNG_NORD).sort(), [o1, o2]);
  assert.deepEqual(zugriff.sichtbareObjekte(ANNA).sort(), [o1, o3]);
  assert.deepEqual(zugriff.sichtbareObjekte({ id: 99, rolle: "objektleitung" }), []);
  assert.deepEqual(zugriff.sichtbareObjekte({ id: 99, rolle: "bereichsleitung", einheitId: null }), []);
});

test("Adressen: fremde Ebenen 403 ohne Namen, unbekannte 404", () => {
  assert.deepEqual(aufloesen(["nl", "sued"], null, LEITUNG_NORD), { status: 403 });
  assert.deepEqual(aufloesen(["nl", "sued", "o3"], null, LEITUNG_NORD), { status: 403 });
  assert.deepEqual(aufloesen(["nl", "nord", "o2"], null, ANNA), { status: 403 });
  assert.equal(aufloesen(["nl"], null, ANNA).status, 403);
  assert.equal(aufloesen(["nl", "west"], null, LEITUNG_NL).status, 404);
  const eigene = aufloesen(["nl", "nord", "o1"], null, LEITUNG_NORD);
  assert.equal(eigene.status, 200);
  assert.equal(eigene.niederlassung.zugriff, false);
  assert.equal(eigene.bereich.zugriff, true);
});

test("Listen enthalten nur die übergebenen Objekte", () => {
  assert.deepEqual(q.getAlleObjekte([o2]).map((o) => o.id), [o2]);
  assert.deepEqual(q.getAlleObjekte([]), []);
  assert.deepEqual(q.getZaehlerJeObjekt([o3]).map((z) => z.objekt_id), [o3]);
});

test("Ziele werden von der Ebene darüber übernommen, zuletzt gilt der Standard", () => {
  assert.deepEqual(zugriff.ziele(sued), { zielQuote: 90, freigabeGrenzeEur: 3000, eingreifenUnter: 80, prueffallTage: 5 });
  assert.equal(zugriff.ziele(nord).zielQuote, 95);
});

test("Freigabe nur durch die Leitung; eine neue Angebotssumme hebt sie auf", () => {
  const protokoll = q.insertProtokoll({ objektId: o1, dateiname: "a.txt", pfad: "a.txt", quelle: "intern" });
  const id = q.insertMangel(protokoll, null, "Notrufsystem erneuern");
  assert.equal(mangelModel.wechsleStatus(id, "angebot", ANNA).success, true);
  assert.equal(mangelModel.aendere(id, { angebotEur: 6400 }, ANNA).success, true);
  assert.equal(mangelModel.wechsleStatus(id, "freigabe", ANNA).mangel.wartet_auf_leitung, true);
  assert.equal(mangelModel.wechsleStatus(id, "beauftragt", ANNA).success, false);
  assert.equal(mangelModel.gibFrei(id, ANNA).status, 403);
  assert.equal(mangelModel.gibFrei(id, { ...LEITUNG_NORD, id: anna }).success, true);
  assert.equal(mangelModel.aendere(id, { angebotEur: 9000 }, ANNA).mangel.wartet_auf_leitung, true);
});

test("Objektleitungen: anlegen, zuweisen, jede hat höchstens ein Objekt", async () => {
  const modell = await import("../model/objektleitungModel.js");
  const { login } = await import("../model/authModel.js");
  const angaben = { name: "Ben", email: "Ben@Test.example", passwort: "startpasswort" };
  assert.equal(modell.anlegen({ ...angaben, passwort: "kurz" }).status, 400);
  const { id: ben } = modell.anlegen(angaben);
  assert.equal(modell.anlegen(angaben).status, 409, "E-Mail schon vergeben");
  assert.equal(login("ben@test.example", "startpasswort", "objektleitung").success, true);
  assert.equal(login("ben@test.example", "startpasswort", "bereichsleitung").success, false);

  assert.deepEqual(modell.liste([o2]).map((l) => l.name), ["Ben"], "fremde bleiben unsichtbar, freie nicht");
  assert.equal(modell.zuweisen(o2, ben).success, true);
  assert.deepEqual(zugriff.sichtbareObjekte({ id: ben, rolle: "objektleitung" }), [o2]);
  assert.equal(modell.zuweisen(o1, ben).status, 409);
  assert.equal(modell.zuweisen(o2, null).success, true);
  assert.equal(modell.zuweisen(o2, 999).status, 404);
});

test("Objektblatt: nur Summen und hochgestufte Fälle", async () => {
  const { objektblatt } = await import("../model/cockpitModel.js");
  const blatt = objektblatt(o1);
  assert.equal(blatt.objekt.name, "o1");
  assert.equal(blatt.objekt.maengelOffen, 1);
  assert.ok(Array.isArray(blatt.faelle) && Array.isArray(blatt.gewerke));
  assert.equal("termine" in blatt, false);
});
