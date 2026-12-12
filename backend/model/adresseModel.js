"use strict";

import * as db from "./database.js";

// Adressen: /niederlassung/bereich/objekt[/anlagen/anlage]/modul/unterseite/kennung?filter
// Hier wird nur der Ebenen-Teil (Slugs) in IDs aufgelöst; Modul, Unterseite und Filter liest das Frontend selbst.

// Rollen und die höchste Ebene, die sie sehen dürfen (Zugriffsregeln je Teilbaum folgen mit AP9)
const HOECHSTE_EBENE = { niederlassungsleitung: 3, bereichsleitung: 2, objektleitung: 1, admin: 3 };
const STUFE = { niederlassung: 3, bereich: 2, objekt: 1, anlage: 0 };

// Pfad eines Objekts aus der Einheiten-Hierarchie (Bereich → Niederlassung)
export function objektPfad(objekt, einheiten = db.getAlleEinheiten()) {
  const bereich = einheiten.find((e) => e.id === objekt.einheit_id);
  const niederlassung = bereich && einheiten.find((e) => e.id === bereich.parent_id);
  if (!bereich || !niederlassung) return null;
  return `/${niederlassung.slug}/${bereich.slug}/${objekt.slug}`;
}

// segmente: [niederlassung, bereich?, objekt?], anlageSlug optional
// Ergebnis: { status: 200 | 403 | 404, ebene, niederlassung, bereich, objekt, anlage }
export function aufloesen(segmente, anlageSlug, rolle = "objektleitung") {
  const [nlSlug, bereichSlug, objektSlug] = segmente;
  const ergebnis = { status: 404 };
  const niederlassung = nlSlug && db.getNiederlassungBySlug(nlSlug);
  if (!niederlassung) return ergebnis;
  ergebnis.niederlassung = { id: niederlassung.id, name: niederlassung.name, slug: niederlassung.slug, pfad: `/${niederlassung.slug}` };
  ergebnis.ebene = "niederlassung";

  if (bereichSlug) {
    const bereich = db.getEinheitBySlug(niederlassung.id, "bereich", bereichSlug);
    if (!bereich) return ergebnis;
    ergebnis.bereich = { id: bereich.id, name: bereich.name, slug: bereich.slug, pfad: `${ergebnis.niederlassung.pfad}/${bereich.slug}` };
    ergebnis.ebene = "bereich";

    if (objektSlug) {
      const objekt = db.getObjektBySlug(bereich.id, objektSlug);
      if (!objekt) return ergebnis;
      ergebnis.objekt = { id: objekt.id, name: objekt.name, slug: objekt.slug, pfad: `${ergebnis.bereich.pfad}/${objekt.slug}` };
      ergebnis.ebene = "objekt";

      if (anlageSlug) {
        const anlage = db.getAnlageBySlug(objekt.id, anlageSlug);
        if (!anlage) return ergebnis;
        ergebnis.anlage = {
          id: anlage.id,
          name: anlage.bezeichnung,
          slug: anlage.slug,
          equipment_nr: anlage.equipment_nr,
          pfad: `${ergebnis.objekt.pfad}/anlagen/${anlage.slug}`,
        };
        ergebnis.ebene = "anlage";
      }
    }
  }
  ergebnis.status = STUFE[ergebnis.ebene] > (HOECHSTE_EBENE[rolle] ?? 1) ? 403 : 200;
  return ergebnis;
}
