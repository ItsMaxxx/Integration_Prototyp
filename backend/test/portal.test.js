// Zugangscodes der Upload-Seite gegen eine eigene Datenbank im Temp-Ordner
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-test-"));
process.env.DB_PATH = path.join(ordner, "test.db");
const { default: db, ...q } = await import("../model/database.js");
const portal = await import("../model/portalModel.js");
after(() => {
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

const bereich = q.insertEinheit({ typ: "bereich", name: "B", slug: "b" });
const objekt = (slug) => q.insertObjekt({ einheitId: bereich, objektleitungId: null, name: slug, slug, adresse: null, auftraggeber: null, planStart: "2026-01-01", portalToken: slug });
const o1 = objekt("o1");
const o2 = objekt("o2");
const elektro = q.insertNachunternehmer({ firma: "Elektro GmbH" });
const aufzug = q.insertNachunternehmer({ firma: "Aufzug AG" });

test("Code gilt nur für seine Firma und sein Objekt", () => {
  const { code, firma } = portal.vergib(o1, elektro, null);
  assert.equal(firma, "Elektro GmbH");
  assert.equal(code.length, 12);
  for (const gruppe of [/[A-Z]/, /[a-z]/, /[2-9]/, /[!#$%&*+=?@]/]) assert.match(code, gruppe);
  assert.doesNotMatch(code, /[Il1Oo0]/);
  assert.equal(portal.pruefe(o1, code).firma, "Elektro GmbH");
  assert.equal(portal.pruefe(o2, code), null);
  assert.equal(portal.pruefe(o1, code).nachunternehmerId, Number(elektro));
  // Zeichen für Zeichen: andere Schreibweise, Leerzeichen oder ein vertauschtes Sonderzeichen gelten nicht
  const tausche = (z) => (z === z.toLowerCase() ? z.toUpperCase() : z.toLowerCase());
  const buchstabe = [...code].findIndex((z) => /[a-zA-Z]/.test(z));
  assert.equal(portal.pruefe(o1, code.slice(0, buchstabe) + tausche(code[buchstabe]) + code.slice(buchstabe + 1)), null);
  assert.equal(portal.pruefe(o1, ` ${code}`), null);
  assert.equal(portal.pruefe(o1, code.replace(/[!#$%&*+=?@]/, (z) => (z === "!" ? "?" : "!"))), null);
});

test("Falsche, leere und zu kurze Codes werden abgewiesen", () => {
  portal.vergib(o1, aufzug, null);
  for (const falsch of ["", null, undefined, 123456789012, "ABCDE", "ABCDEFGHJKLM", "x".repeat(500)]) assert.equal(portal.pruefe(o1, falsch), null);
});

test("Erneuern macht den alten Code ungültig, Sperren den aktuellen", () => {
  const alt = portal.vergib(o2, elektro, null, [o1, o2]).code;
  const neu = portal.vergib(o2, elektro, null, [o1, o2]).code;
  assert.equal(portal.pruefe(o2, alt), null);
  assert.equal(portal.pruefe(o2, neu).firma, "Elektro GmbH");
  assert.equal(portal.sperre(o2, elektro).success, true);
  assert.equal(portal.pruefe(o2, neu), null);
  assert.equal(portal.sperre(o2, elektro).success, false);
  const zugang = portal.liste(o2).find((z) => z.nachunternehmer_id === Number(elektro));
  assert.ok(zugang.gesperrt_am);
  // Erneuern hebt die Sperre auf
  const wieder = portal.vergib(o2, elektro, null, [o1, o2]).code;
  assert.equal(portal.pruefe(o2, wieder).firma, "Elektro GmbH");
});

test("Die Liste enthält keine Hashes, und eine unbekannte Firma bekommt keinen Code", () => {
  for (const z of portal.liste(o1)) {
    assert.equal(z.code_hash, undefined);
    assert.equal(z.code_salz, undefined);
  }
  assert.equal(portal.vergib(o1, 9999, null).status, 404);
});
