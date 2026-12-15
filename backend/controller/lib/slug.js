"use strict";

// Kennungen für Adressen wie /rhein-main/frankfurt/mainzer-landstrasse/anlagen/az-0417.
// Modulnamen sind gesperrt, damit ein Pfad eindeutig bleibt.

export const GESPERRTE_SLUGS = [
  "uebersicht", "termine", "nachweise", "maengel", "anlagen", "berichte", "nachunternehmer",
  "objekte", "entscheidungen",
  "einstellungen", "meine-objekte", "upload", "login", "api", "neu",
];

export function slugify(text) {
  const slug = String(text || "")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "eintrag";
}

// Hängt -2, -3 … an, bis der Slug weder gesperrt noch unter den Geschwistern vergeben ist
export function eindeutigerSlug(text, vergeben = []) {
  const basis = slugify(text);
  const belegt = new Set([...GESPERRTE_SLUGS, ...vergeben]);
  if (!belegt.has(basis)) return basis;
  for (let i = 2; ; i++) {
    const kandidat = `${basis}-${i}`;
    if (!belegt.has(kandidat)) return kandidat;
  }
}
