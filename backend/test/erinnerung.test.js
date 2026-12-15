// Welche E-Mails sind fällig? Gegen eine eigene Datenbank im Temp-Ordner, ohne Versand.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-test-"));
process.env.DB_PATH = path.join(ordner, "test.db");
delete process.env.SMTP_HOST;
const { default: db, ...q } = await import("../model/database.js");
const { faelligeMails, montag } = await import("../model/erinnerungModel.js");
const einstellungen = await import("../model/einstellungenModel.js");
after(() => {
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

const HEUTE = "2026-12-14"; // ein Montag
const nl = q.insertEinheit({ typ: "niederlassung", name: "NL", slug: "nl" });
const bereich = q.insertEinheit({ typ: "bereich", parentId: nl, name: "B", slug: "b" });
const id = q.insertBenutzer({ email: "anna@test.example", passwortHash: "x", name: "Anna" });
const anna = { id, name: "Anna", email: "anna@test.example" };
const objektId = q.insertObjekt({ einheitId: bereich, objektleitungId: id, name: "O", slug: "o", adresse: null, auftraggeber: null, planStart: "2026-01-01", portalToken: "t" });
const anlageId = q.insertAnlage({ objektId, bezeichnung: "Aufzug", slug: "aufzug" });
const position = (rest) => q.insertPosition({ objektId, anlageId, art: "sv_pruefung", zyklusMonate: 24, ...rest });
const gelb = q.insertTermin(position({}), "2027-03-31");
q.insertTermin(position({ kostenstelle: "KST 1" }), "2027-03-31");
q.insertTermin(position({}), "2028-03-31");

const merke = (mails) => mails.forEach((m) => m.merken.forEach((e) => q.insertErinnerung({ ...e, empfaengerId: id })));

test("Montag der Woche", () => {
  assert.equal(montag("2026-12-14"), "2026-12-14");
  assert.equal(montag("2026-12-20"), "2026-12-14");
});

test("Nur Unvergebenes in der Vorwarnzeit, und jede Erinnerung genau einmal", () => {
  const mails = faelligeMails(anna, HEUTE);
  assert.deepEqual(mails.map((m) => m.merken[0].art), ["gelb", "wochenliste"]);
  assert.deepEqual(mails[0].merken, [{ art: "gelb", terminId: gelb }]);
  assert.match(mails[0].text, /:\/\/objekt\.[^/]+\/nl\/b\/o\/anlagen\/aufzug/);
  merke(mails);
  assert.deepEqual(faelligeMails(anna, HEUTE), []);
  assert.deepEqual(faelligeMails(anna, "2026-12-21").map((m) => m.merken[0].art), ["wochenliste"]);
});

test("Prüffall erst nach mehr als 3 Tagen; abgewählte Benachrichtigungen entfallen", () => {
  const p = q.insertProtokoll({ objektId, dateiname: "bericht.pdf", pfad: "x", quelle: "intern" });
  db.prepare("UPDATE protokolle SET zuordnung = 'pruefen', eingegangen_am = '2026-12-11 09:00:00' WHERE id = ?").run(p);
  assert.deepEqual(faelligeMails(anna, HEUTE), []);
  assert.deepEqual(faelligeMails(anna, "2026-12-15").map((m) => m.merken[0]), [{ art: "prueffall", protokollId: p }]);
  einstellungen.speichern(id, { benachrichtigungen: { prueffall: false } });
  assert.deepEqual(faelligeMails(anna, "2026-12-15"), []);
});
