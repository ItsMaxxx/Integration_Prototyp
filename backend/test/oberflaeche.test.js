import test from "node:test";
import assert from "node:assert/strict";
import { oberflaecheVon } from "../controller/lib/oberflaeche.js";

test("Die Subdomain legt die Rolle fest", () => {
  assert.deepEqual(oberflaecheVon("objekt.localhost"), { id: "objekt", rolle: "objektleitung" });
  assert.equal(oberflaecheVon("Bereich.proofm.example").rolle, "bereichsleitung");
  assert.equal(oberflaecheVon("niederlassung.proofm.example").rolle, "niederlassungsleitung");
});

test("Adressen ohne Ebene haben keine Rolle", () => {
  for (const host of ["localhost", "objekt", "proofm.example", "www.objekt.example", "constructor.localhost", "", undefined]) assert.equal(oberflaecheVon(host), null, host);
});
