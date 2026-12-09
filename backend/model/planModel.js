"use strict";

import * as db from "./database.js";
import { berechneFaelligkeiten, monatsende } from "../controller/lib/plan.js";

// Erzeugt die Termine einer Position im Planungshorizont. versatz verteilt Jahreswartungen über das Jahr;
// ist eine letzte Durchführung bekannt, rechnen die Fristen rollierend ab diesem Datum.
export function erzeugeTermine(positionId, planStart, zyklusMonate, versatz, letzteDurchfuehrung = null) {
  const faelligkeiten = berechneFaelligkeiten(planStart, zyklusMonate, versatz, { letzteDurchfuehrung });
  return faelligkeiten.map((faelligAm) => db.insertTermin(positionId, faelligAm));
}

// Nach jedem Nachweis aufrufen. Merkt sich die letzte Durchführung der Position.
// Bei SV-Prüfungen rechnet der Folgetermin ab dem tatsächlichen Prüfdatum statt ab dem Planraster:
// offene Termine nach dem letzten Nachweis bekommen neue Fristen. Die Termin-IDs bleiben dabei erhalten,
// damit Vorschläge in offenen Prüffällen gültig bleiben; überzählige Termine werden gelöscht, fehlende angelegt.
// Mit neuPlanen = false (Nachweis zurückgenommen) wird nur die letzte Durchführung aktualisiert.
// Läuft in der Transaktion des Aufrufers.
export function planeFolgetermine(positionId, { neuPlanen = true } = {}) {
  const position = db.getPositionById(positionId);
  if (!position) return { geaendert: 0 };

  const termine = db.getTermineByPosition(positionId);
  const letzter = termine
    .filter((t) => t.status === "nachgewiesen" && t.nachgewiesen_am)
    .reduce((a, b) => (!a || b.faellig_am > a.faellig_am ? b : a), null);
  if (!letzter) return { geaendert: 0 };

  db.setLetzteDurchfuehrung(positionId, letzter.nachgewiesen_am);
  if (!neuPlanen || position.art !== "sv_pruefung") return { geaendert: 0 };

  let fristen = berechneFaelligkeiten(position.plan_start, position.zyklus_monate, 0, {
    letzteDurchfuehrung: letzter.nachgewiesen_am,
  }).filter((f) => f > letzter.faellig_am);
  // Sehr früh nachgewiesen (Datum lange vor der Frist): trotzdem genau einen Folgetermin behalten
  if (fristen.length === 0) fristen = [monatsende(letzter.faellig_am, position.zyklus_monate)];

  const offen = termine.filter((t) => t.status === "offen" && t.faellig_am > letzter.faellig_am);
  let geaendert = 0;
  fristen.forEach((frist, i) => {
    if (offen[i]) {
      if (offen[i].faellig_am !== frist) geaendert += db.updateTerminFrist(offen[i].id, frist);
    } else {
      db.insertTermin(positionId, frist);
      geaendert++;
    }
  });
  offen.slice(fristen.length).forEach((t) => (geaendert += db.deleteTermin(t.id)));
  return { geaendert };
}
