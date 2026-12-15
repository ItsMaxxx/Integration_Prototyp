"use strict";

import * as db from "./database.js";
import { sichtbareEinheiten, sichtbareObjekte } from "./zugriffModel.js";

// Adressen: /niederlassung/bereich/objekt[/anlagen/anlage]/modul/unterseite/kennung?filter
// Hier wird nur der Ebenen-Teil (Slugs) in IDs aufgelöst; Modul, Unterseite und Filter liest das Frontend selbst.

// Pfad einer Niederlassung oder eines Bereichs; das Unternehmen hat keine eigene Adresse
export function einheitPfad(einheitId, einheiten = db.getAlleEinheiten()) {
  const slugs = [];
  let e = einheiten.find((x) => x.id === einheitId);
  while (e && e.typ !== "unternehmen") {
    slugs.unshift(e.slug);
    e = einheiten.find((x) => x.id === e.parent_id);
  }
  return slugs.length ? `/${slugs.join("/")}` : null;
}

// Pfad eines Objekts aus der Einheiten-Hierarchie (Bereich → Niederlassung)
export function objektPfad(objekt, einheiten = db.getAlleEinheiten()) {
  const bereich = einheiten.find((e) => e.id === objekt.einheit_id);
  const niederlassung = bereich && einheiten.find((e) => e.id === bereich.parent_id);
  if (!bereich || !niederlassung) return null;
  return `/${niederlassung.slug}/${bereich.slug}/${objekt.slug}`;
}

// segmente: [niederlassung, bereich?, objekt?], anlageSlug optional
// Ergebnis: { status: 200 | 403 | 404, ebene, niederlassung, bereich, objekt, anlage }
// Bei 403 ohne weitere Angaben, damit fremde Namen nicht sichtbar werden. `zugriff` an Niederlassung und Bereich
// sagt, ob die Ebene in den Brotkrumen anklickbar ist.
export function aufloesen(segmente, anlageSlug, benutzer) {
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
  const einheiten = sichtbareEinheiten(benutzer);
  const erlaubt = ergebnis.objekt
    ? sichtbareObjekte(benutzer).includes(ergebnis.objekt.id)
    : einheiten.includes((ergebnis.bereich || ergebnis.niederlassung).id);
  if (!erlaubt) return { status: 403 };
  for (const ebene of ["niederlassung", "bereich"]) {
    if (ergebnis[ebene]) ergebnis[ebene].zugriff = einheiten.includes(ergebnis[ebene].id);
  }
  ergebnis.status = 200;
  return ergebnis;
}
