"use strict";

// Gibt alle Demo-Zugänge als Markdown-Tabelle aus: npm run zugaenge
import { BEREICHSLEITUNGEN, EINHEITEN, HAUPTKONTEN, OBJEKTE, OBJEKTLEITUNGEN } from "./demo-daten.js";

const bereichName = (slug) => EINHEITEN.bereiche.find((b) => b.slug === slug)?.name ?? slug;
const zeilen = [
  ["Niederlassungsleitung", EINHEITEN.niederlassung.name, "niederlassung", HAUPTKONTEN.niederlassungsleitung],
  ["Bereichsleitung", bereichName(EINHEITEN.bereiche[0].slug), "bereich", HAUPTKONTEN.bereichsleitung],
  ["Objektleitung", `${OBJEKTE[0].name} (${bereichName(OBJEKTE[0].bereich)})`, "objekt", HAUPTKONTEN.objektleitung],
  ...Object.entries(BEREICHSLEITUNGEN).map(([slug, p]) => ["Bereichsleitung", bereichName(slug), "bereich", p]),
  ...OBJEKTE.filter((o) => o.objektleitung).map((o) => ["Objektleitung", `${o.name} (${bereichName(o.bereich)})`, "objekt", OBJEKTLEITUNGEN[o.objektleitung]]),
];

console.log("| Ebene | Zuständig für | Anmeldung | Name | E-Mail | Passwort |");
console.log("|---|---|---|---|---|---|");
for (const [ebene, fuer, sub, { name, email, passwort }] of zeilen) {
  console.log(`| ${ebene} | ${fuer} | ${sub}.… | ${name} | ${email} | ${passwort} |`);
}
