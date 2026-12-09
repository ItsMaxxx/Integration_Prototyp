"use strict";

import * as db from "./database.js";
import { gruppiereAnlagen, anlagenSchluessel } from "../controller/lib/lvParser.js";
import { erzeugeStichworte } from "../controller/lib/fachbegriffe.js";
import { eindeutigerSlug } from "../controller/lib/slug.js";

// Ordnet Positionen (vervollständigt, mit `anlage`-Text) Anlagen eines Objekts zu und legt fehlende an.
//   - anlageId an der Position: bestehende Anlage des Objekts verwenden
//   - sonst gleichnamige Anlage des Objekts wiederverwenden (zweites LV für dasselbe Objekt)
//   - sonst je Gruppe aus gruppiereAnlagen() eine neue Anlage
// stammdaten(bezeichnung) kann Equipment-Nr., Hersteller usw. für neue Anlagen liefern (Seed).
// Gibt je Position die Anlagen-ID zurück (gleiche Reihenfolge wie die Eingabe). Läuft in der Transaktion des Aufrufers.
export function ordneAnlagenZu(objektId, positionen, stammdaten = () => null) {
  const bestehende = db.getAnlagenByObjekt(objektId);
  const nachSchluessel = new Map(bestehende.map((a) => [anlagenSchluessel(a.bezeichnung), a.id]));
  const slugs = bestehende.map((a) => a.slug);
  const ergebnis = new Array(positionen.length).fill(null);

  positionen.forEach((p, i) => {
    if (p.anlageId && bestehende.some((a) => a.id === p.anlageId)) ergebnis[i] = p.anlageId;
  });

  const offen = positionen.map((p, i) => ({ ...p, index: i })).filter((p) => ergebnis[p.index] === null);
  for (const gruppe of gruppiereAnlagen(offen)) {
    const indizes = gruppe.positionen.map((j) => offen[j].index);
    let anlageId = gruppe.schluessel.startsWith("gruppe:") ? null : nachSchluessel.get(gruppe.schluessel);
    if (!anlageId) {
      const extra = stammdaten(gruppe.bezeichnung) || {};
      const slug = eindeutigerSlug(extra.equipmentNr || gruppe.bezeichnung, slugs);
      slugs.push(slug);
      anlageId = db.insertAnlage({
        objektId,
        bezeichnung: gruppe.bezeichnung,
        slug,
        gewerk: gruppe.gewerk,
        ...extra,
        stichworte: erzeugeStichworte(gruppe.bezeichnung, extra.standort, gruppe.gewerk),
      });
      if (!gruppe.schluessel.startsWith("gruppe:")) nachSchluessel.set(gruppe.schluessel, anlageId);
    }
    indizes.forEach((i) => (ergebnis[i] = anlageId));
  }
  return ergebnis;
}
