// Demo-Daten gegen eine eigene Datenbank im Temp-Ordner. Der Seed rechnet relativ zu heute, deshalb an mehreren Tagen.
import test, { after, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "proofm-test-"));
process.env.DB_PATH = path.join(ordner, "test.db");
process.env.UPLOAD_DIR = path.join(ordner, "uploads");
const { default: db, ...q } = await import("../model/database.js");
const { login, seedDemoBenutzer, seedDemoRollen } = await import("../model/authModel.js");
const { seedDemo } = await import("../scripts/seed.js");
const { cockpit, entscheidungen } = await import("../model/cockpitModel.js");
const { faelligeMails } = await import("../model/erinnerungModel.js");
const { heimFuer, startseiteFuer } = await import("../model/einstellungenModel.js");
const { objekteUnter, sichtbareObjekte } = await import("../model/zugriffModel.js");
const { BEREICHSLEITUNGEN, HAUPTKONTEN, OBJEKTLEITUNGEN } = await import("../scripts/demo-daten.js");
after(() => {
  db.close();
  fs.rmSync(ordner, { recursive: true, force: true });
});

function seedeAm(datum) {
  mock.timers.enable({ apis: ["Date"], now: new Date(`${datum}T10:00:00`) });
  db.exec("DELETE FROM objekte; DELETE FROM nachunternehmer; DELETE FROM benutzer; DELETE FROM einheiten;");
  seedDemoBenutzer();
  seedDemo();
  seedDemoRollen();
  const niederlassung = q.getAlleEinheiten().find((e) => e.typ === "niederlassung");
  const ids = objekteUnter(niederlassung.id);
  return { niederlassung, ids, uebersicht: cockpit(niederlassung, ids), faelle: entscheidungen(ids) };
}

for (const datum of ["2026-12-14", "2027-01-01", "2027-01-31", "2027-02-28", "2027-03-02", "2027-08-31"]) {
  test(`Seed am ${datum}: 64 Objekte in 10 Bereichen mit derselben Ausgangslage`, (t) => {
    t.after(() => mock.timers.reset());
    const { uebersicht, faelle } = seedeAm(datum);
    const { kennzahlen: k, ziele, bereiche, objekte } = uebersicht;

    assert.deepEqual(bereiche.map((b) => [b.name, b.stand.gesamt]), [
      ["Bereich Aschaffenburg", 6], ["Bereich Bad Homburg", 7], ["Bereich Darmstadt", 6], ["Bereich Frankfurt", 6], ["Bereich Friedberg", 7],
      ["Bereich Hanau", 6], ["Bereich Mainz", 7], ["Bereich Offenbach", 6], ["Bereich Rüsselsheim", 6], ["Bereich Wiesbaden", 7],
    ]);
    assert.deepEqual(k.stand, { ohne_plan: 0, eingreifen: 9, beobachten: 14, im_plan: 41, gesamt: 64 });
    assert.equal(k.svUeberfaellig, 6);
    assert.equal(k.ueberfaellig, 45);
    assert.ok(k.quote >= 85 && k.quote < ziele.zielQuote, `Nachweisquote ${k.quote} %`);
    assert.ok(k.vergabe.gesichert < k.vergabe.gesamt);
    assert.ok(objekte.every((o) => o.objektleitung));

    // Frankfurt ist der Bereich des Demo-Kontos: Durchgang und Produkttest rechnen mit diesen Zahlen
    const frankfurt = bereiche.find((b) => b.slug === "frankfurt");
    assert.deepEqual([frankfurt.stand, frankfurt.ueberfaellig, frankfurt.svUeberfaellig], [{ ohne_plan: 0, eingreifen: 2, beobachten: 2, im_plan: 2, gesamt: 6 }, 8, 2]);

    // Niederlassung: jeder Bereich hat eine Bereichsleitung; nur Offenbach braucht Aufmerksamkeit (Quote dauerhaft unter Ziel)
    assert.ok(bereiche.every((b) => b.bereichsleitung));
    assert.deepEqual(k.zustaendigkeit, { ohneBereichsleitung: 0, ohneObjektleitung: 0, ohnePlan: 0 });
    const auffaellig = bereiche.filter((b) => b.gruende.length);
    assert.deepEqual(auffaellig.map((b) => b.slug), ["offenbach"]);
    assert.ok(auffaellig[0].gruende.includes("dauer"), auffaellig[0].gruende.join(", "));
    assert.equal(k.bereicheAufmerksamkeit, 1);

    const anzahl = (art) => faelle.filter((f) => f.art === art).length;
    assert.deepEqual([anzahl("freigabe"), anzahl("sv"), anzahl("prueffall")], [4, 6, 3]);

    const zuSpaet = db.prepare("SELECT COUNT(*) AS n FROM protokolle WHERE date(eingegangen_am) >= ?").get(datum).n;
    assert.equal(zuSpaet, 0, "kein Bericht liegt in der Zukunft");
  });
}

test("Prüffälle schlagen die richtige Anlage vor, Mängel haben einen Verlauf bis zur aktuellen Stufe", (t) => {
  t.after(() => mock.timers.reset());
  const { ids } = seedeAm("2026-12-14");
  const vorschlaege = q.getProtokolle({ objektIds: ids, zuordnung: "pruefen" }).map((p) => [p.objekt_name, JSON.parse(p.vorschlaege).map((v) => q.getTerminById(v.termin_id).anlage)]);
  const fuer = (name) => vorschlaege.find(([objekt]) => objekt === name)[1];
  assert.equal(fuer("Logistikzentrum Fechenheim")[0], "Sprinkleranlage");
  assert.deepEqual(fuer("Bürocampus Niederrad").slice(0, 2).sort(), ["Trinkwasseranlage Haus A", "Trinkwasseranlage Haus B"]);

  for (const m of q.getMaengel({ objektIds: ids })) {
    const historie = q.getMangelHistorie(m.id);
    assert.equal(historie[0].status, m.status);
    assert.equal(historie.at(-1).am.slice(0, 10), q.getProtokollById(m.protokoll_id).eingegangen_am.slice(0, 10), "gemeldet mit dem Bericht");
    assert.deepEqual(historie.map((h) => h.am), historie.map((h) => h.am).sort().reverse(), "neueste zuerst");
  }
});

test("Drei Hauptkonten und ein eigener Zugang je erfundener Person; nur die Hauptkonten bekommen E-Mails", (t) => {
  t.after(() => mock.timers.reset());
  seedeAm("2026-12-14");
  const [demo, ...erfunden] = q.getAlleBenutzer();
  const leitungen = erfunden.splice(-2);
  assert.equal(erfunden.length, 63 + 9, "63 Objektleitungen und 9 Bereichsleitungen");
  assert.deepEqual([demo, ...leitungen].map((b) => b.email), Object.values(HAUPTKONTEN).map((p) => p.email));
  for (const b of erfunden) assert.deepEqual(faelligeMails(b), []);

  // Jede Person meldet sich mit ihrem eigenen Passwort an, und nur an der Oberfläche ihrer Ebene
  const ROLLEN = ["objektleitung", "bereichsleitung", "niederlassungsleitung"];
  const personen = [...Object.values(HAUPTKONTEN), ...Object.values(BEREICHSLEITUNGEN), ...Object.values(OBJEKTLEITUNGEN)];
  assert.equal(new Set(personen.map((p) => p.passwort)).size, personen.length, "jedes Passwort nur einmal");
  const passwort = Object.fromEntries(personen.map((p) => [p.email, p.passwort]));
  for (const b of [demo, ...leitungen, ...erfunden]) {
    const eigene = q.getRollen(b.id).map((r) => r.rolle);
    assert.deepEqual(ROLLEN.filter((rolle) => login(b.email, passwort[b.email], rolle).success), eigene, b.email);
    assert.equal(login(b.email, "falsch", eigene[0]).success, false);
    assert.equal(login(b.email, passwort[b.email]).success, false, "ohne Ebene keine Anmeldung");
  }

  // Jede Objektleitung hat genau ein Objekt
  const objektleitungen = erfunden.filter((b) => q.getRollen(b.id).some((r) => r.rolle === "objektleitung"));
  assert.equal(objektleitungen.length, 63);
  const jeLeitung = [demo, ...objektleitungen].map((b) => sichtbareObjekte({ id: b.id, rolle: "objektleitung" }).length);
  assert.deepEqual(new Set(jeLeitung), new Set([1]));
  const { user } = login(demo.email, HAUPTKONTEN.objektleitung.passwort, "objektleitung");
  assert.equal(heimFuer(user), "/rhein-main/frankfurt/mainzer-landstrasse");
  assert.equal(startseiteFuer(user), "/rhein-main/frankfurt/mainzer-landstrasse/uebersicht");
  const prueffaelle = q.getProtokolle({ objektIds: sichtbareObjekte({ id: demo.id, rolle: "objektleitung" }), zuordnung: "pruefen" });
  assert.equal(prueffaelle.length, 0, "Testpersonen starten ohne Prüffall (H4)");
});
