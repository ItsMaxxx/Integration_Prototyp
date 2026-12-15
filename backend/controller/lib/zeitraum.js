"use strict";

import { monatsende, plusMonate } from "./plan.js";

// Zeiträume der Berichte: "2026-11" (Monat), "2026-q4" (Quartal), "2026" (Jahr)
const MUSTER = /^(\d{4})(?:-(?:(0[1-9]|1[0-2])|q([1-4])))?$/;

// Ergebnis: { schluessel, art: monat | quartal | jahr, von, bis } oder null, wenn der Schlüssel nicht passt
export function zeitraum(schluessel) {
  const treffer = MUSTER.exec(String(schluessel));
  if (!treffer) return null;
  const [, jahr, monat, quartal] = treffer;
  const art = monat ? "monat" : quartal ? "quartal" : "jahr";
  const erster = monat || String(quartal ? (Number(quartal) - 1) * 3 + 1 : 1).padStart(2, "0");
  const von = `${jahr}-${erster}-01`;
  return { schluessel: treffer[0], art, von, bis: monatsende(von, { monat: 0, quartal: 2, jahr: 11 }[art]) };
}

// Alle Monate zwischen zwei Daten, auch angebrochene: ["2026-11", "2026-12", …]
export function monateZwischen(von, bis) {
  const monate = [];
  for (let m = `${von.slice(0, 7)}-01`; m <= bis; m = plusMonate(m, 1)) monate.push(m.slice(0, 7));
  return monate;
}

// Wählbare Zeiträume zwischen zwei Daten, der früheste zuerst
export function zeitraeumeZwischen(von, bis) {
  const monat = monateZwischen(von, bis);
  return {
    monat,
    quartal: [...new Set(monat.map((m) => `${m.slice(0, 4)}-q${Math.ceil(Number(m.slice(5)) / 3)}`))],
    jahr: [...new Set(monat.map((m) => m.slice(0, 4)))],
  };
}
