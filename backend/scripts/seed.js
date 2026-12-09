"use strict";

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { styleText } from "node:util";
import db, * as q from "../model/database.js";
import { erzeugeTermine, planeFolgetermine } from "../model/planModel.js";
import { ordneAnlagenZu } from "../model/anlageModel.js";
import { vervollstaendige } from "../controller/lib/lvParser.js";
import { isoDatum, heuteIso } from "../controller/lib/plan.js";
import {
  NACHUNTERNEHMER,
  LV_POSITIONEN,
  LV_POSITIONEN_FILIALE,
  OFFEN_LASSEN,
  EINHEITEN,
  ANLAGEN_STAMMDATEN,
} from "./demo-daten.js";

// Füllt eine leere Datenbank mit Ebenen, zwei Demo-Objekten, Anlagen und Nachweis-Historie,
// damit Dashboard, Ampel, Vorschau und Nachweisquote sofort etwas zeigen.
export function seedDemo() {
  if (q.getAlleObjekte().length > 0) return false;

  const protokollOrdner = path.resolve(process.env.UPLOAD_DIR, "protokolle");
  fs.mkdirSync(protokollOrdner, { recursive: true });

  const nuIds = NACHUNTERNEHMER.map((nu) => q.insertNachunternehmer(nu));

  q.transaction(() => {
    const bereiche = legeEinheitenAn();
    anlegen({
      einheitId: bereiche.frankfurt,
      name: "Bürohaus Mainzer Landstraße",
      slug: "mainzer-landstrasse",
      adresse: "Mainzer Landstraße 120, 60327 Frankfurt am Main",
      auftraggeber: "Bank AG – Corporate FM",
      monateZurueck: 8,
      positionen: LV_POSITIONEN,
      offenLassen: OFFEN_LASSEN,
      stammdaten: ANLAGEN_STAMMDATEN,
      nuIds,
      protokollOrdner,
    });
    anlegen({
      einheitId: bereiche.wiesbaden,
      name: "Filiale Wiesbaden Wilhelmstraße",
      slug: "wilhelmstrasse",
      adresse: "Wilhelmstraße 40, 65183 Wiesbaden",
      auftraggeber: "Bank AG – Corporate FM",
      monateZurueck: 4,
      positionen: LV_POSITIONEN_FILIALE,
      offenLassen: [],
      stammdaten: {},
      nuIds,
      protokollOrdner,
    });
  });

  console.log(styleText("green", "Demo-Daten (Ebenen, 2 Objekte mit Anlagen, Nachunternehmer, Protokoll-Historie) angelegt."));
  return true;
}

function legeEinheitenAn() {
  const { unternehmen, niederlassung, bereiche } = EINHEITEN;
  const unternehmenId = q.insertEinheit({ ...unternehmen, typ: "unternehmen" });
  const niederlassungId = q.insertEinheit({ ...niederlassung, typ: "niederlassung", parentId: unternehmenId });
  return Object.fromEntries(
    bereiche.map((b) => [b.slug, q.insertEinheit({ ...b, typ: "bereich", parentId: niederlassungId })]),
  );
}

function anlegen({ einheitId, name, slug, adresse, auftraggeber, monateZurueck, positionen, offenLassen, stammdaten, nuIds, protokollOrdner }) {
  const d = new Date();
  const planStart = isoDatum(new Date(d.getFullYear(), d.getMonth() - monateZurueck, 1));
  const objektId = q.insertObjekt({
    einheitId,
    name,
    slug,
    adresse,
    auftraggeber,
    planStart,
    portalToken: crypto.randomBytes(16).toString("hex"),
  });

  const heute = heuteIso();
  let zaehler = 0;

  const vollstaendig = positionen.map((roh) => vervollstaendige(roh));
  const anlageIds = ordneAnlagenZu(objektId, vollstaendig, (bezeichnung) => stammdaten[bezeichnung] || null);

  positionen.forEach((roh, index) => {
    const p = vollstaendig[index];
    const letzte = roh.letzteVorMonaten ? isoDatum(new Date(d.getFullYear(), d.getMonth() - roh.letzteVorMonaten, 12)) : null;
    const positionId = q.insertPosition({
      ...p,
      objektId,
      anlageId: anlageIds[index],
      letzteDurchfuehrungAm: letzte,
      kostenstelle: roh.kostenstelle || null,
      nachunternehmerId: roh.nu !== undefined ? nuIds[roh.nu] : null,
    });
    erzeugeTermine(positionId, planStart, p.zyklusMonate, index, letzte);

    // Vergangene Termine nachweisen – bis auf den jeweils letzten bei "offenLassen"
    const vergangen = q.getTermineByPosition(positionId).filter((t) => t.faellig_am < heute);
    vergangen.forEach((termin, i) => {
      const istLetzter = i === vergangen.length - 1;
      if (istLetzter && offenLassen.includes(roh.posNr)) return;

      // Durchführung ein paar Tage vor der Frist, Eingang zwei Tage danach
      const durchgefuehrt = verschiebe(termin.faellig_am, -(3 + (zaehler % 9)));
      const eingegangen = verschiebe(durchgefuehrt, 2);
      const dateiname = `Protokoll_${roh.posNr}_${durchgefuehrt}.txt`;
      const pfad = path.join(protokollOrdner, `demo-${objektId}-${termin.id}.txt`);
      const text = demoProtokoll(name, roh, durchgefuehrt);
      fs.writeFileSync(pfad, text, "utf8");

      const manuell = zaehler % 6 === 5; // ein Teil wurde per Hand bestätigt → realistischer Automatisierungsgrad
      const protokollId = db
        .prepare(
          `INSERT INTO protokolle (objekt_id, nummer, dateiname, pfad, mimetype, text, quelle, eingegangen_am, durchfuehrung_am,
                                   termin_id, konfidenz, zuordnung, methode)
           VALUES (?, ?, ?, ?, 'text/plain', ?, ?, ?, ?, ?, ?, ?, 'regel')`,
        )
        .run(
          objektId,
          q.naechsteNummer("protokolle", "PR", eingegangen.slice(0, 4)),
          dateiname,
          pfad,
          text,
          roh.verantwortung === "extern" ? "portal" : "intern",
          `${eingegangen} 09:${String(10 + (zaehler % 50)).padStart(2, "0")}:00`,
          durchgefuehrt,
          termin.id,
          manuell ? 1 : 0.95,
          manuell ? "manuell" : "auto",
        ).lastInsertRowid;
      q.setTerminNachgewiesen(termin.id, protokollId, durchgefuehrt);
      planeFolgetermine(positionId);

      if (roh.posNr === "2.2" && i === 0) {
        q.insertMangel(protokollId, positionId, "RWA-Klappe Treppenhaus 3. OG schließt nicht vollständig – Antrieb tauschen");
      }
      zaehler++;
    });
  });
}

function verschiebe(iso, tage) {
  const [j, m, t] = iso.split("-").map(Number);
  return isoDatum(new Date(j, m - 1, t + tage));
}

function demoProtokoll(objektName, p, datum) {
  const [j, m, t] = datum.split("-");
  return [
    `Wartungsprotokoll`,
    `Objekt: ${objektName}`,
    `LV-Pos. ${p.posNr} – ${p.anlage}`,
    `Leistung: ${p.leistung}`,
    `Grundlage: ${p.norm}`,
    `Prüfdatum: ${t}.${m}.${j}`,
    ``,
    `Ergebnis: Anlage betriebsbereit.`,
    `Mängel: keine`,
  ].join("\n");
}
