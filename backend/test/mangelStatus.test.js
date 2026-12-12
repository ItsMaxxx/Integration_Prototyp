import test from "node:test";
import assert from "node:assert/strict";
import { STUFEN, brauchtFreigabe, pruefeWechsel } from "../controller/lib/mangelStatus.js";

const GRENZE = 5000;
const mangel = (status, rest = {}) => ({ status, angebot_eur: 1000, freigegeben_am: null, ...rest });

test("Ein Mangel durchläuft alle sieben Stufen der Reihe nach", () => {
  assert.equal(STUFEN.length, 7);
  for (let i = 0; i < 6; i++) assert.equal(pruefeWechsel(mangel(STUFEN[i]), STUFEN[i + 1], GRENZE).erlaubt, true, STUFEN[i]);
});

test("Überspringen und unbekannte Status sind verboten, ein Schritt zurück ist erlaubt", () => {
  assert.equal(pruefeWechsel(mangel("gemeldet"), "beauftragt", GRENZE).erlaubt, false);
  assert.equal(pruefeWechsel(mangel("gemeldet"), "erledigt", GRENZE).erlaubt, false);
  assert.equal(pruefeWechsel(mangel("behoben"), "beauftragt", GRENZE).erlaubt, true);
});

test("Ohne Angebotssumme keine Freigabe", () => {
  assert.equal(pruefeWechsel(mangel("angebot", { angebot_eur: null }), "freigabe", GRENZE).erlaubt, false);
});

test("Über der Freigabegrenze wird erst nach der Freigabe der Leitung beauftragt", () => {
  const teuer = mangel("freigabe", { angebot_eur: 6400 });
  assert.equal(brauchtFreigabe(teuer, GRENZE), true);
  assert.equal(pruefeWechsel(teuer, "beauftragt", GRENZE).erlaubt, false);
  assert.equal(pruefeWechsel({ ...teuer, freigegeben_am: "2026-12-12" }, "beauftragt", GRENZE).erlaubt, true);
  assert.equal(brauchtFreigabe(mangel("freigabe", { angebot_eur: 5000 }), GRENZE), false);
});
