"use strict";

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { styleText } from "node:util";
import db, * as q from "../model/database.js";
import { erzeugeTermine, planeFolgetermine } from "../model/planModel.js";
import { ordneAnlagenZu } from "../model/anlageModel.js";
import { BENACHRICHTIGUNGEN } from "../model/einstellungenModel.js";
import { hashPasswort } from "../model/authModel.js";
import { vervollstaendige } from "../controller/lib/lvParser.js";
import { analysiereText, ordneZu } from "../controller/lib/matcher.js";
import { pruefeWechsel, STUFEN } from "../controller/lib/mangelStatus.js";
import { pruefePflichtangaben } from "../controller/lib/pflichtangaben.js";
import { isoDatum, heuteIso, plusMonate, plusTage, tageZwischen, VORWARNUNG_STANDARD_MONATE } from "../controller/lib/plan.js";
import { BEREICHSLEITUNGEN, NACHUNTERNEHMER, EINHEITEN, OBJEKTE, OBJEKTLEITUNGEN, ZUVERLAESSIGKEIT } from "./demo-daten.js";

// Füllt eine leere Datenbank mit Ebenen, Demo-Objekten, Anlagen, Nachweis-Historie, Mängeln und Prüffällen,
// damit Übersichten, Ampel, Verläufe und Entscheidungen sofort etwas zeigen. Alle Daten sind relativ zu heute.
export function seedDemo() {
  if (q.getAlleObjekte().length > 0) return false;

  const protokollOrdner = path.resolve(process.env.UPLOAD_DIR, "protokolle");
  fs.mkdirSync(protokollOrdner, { recursive: true });

  q.transaction(() => {
    const nuIds = NACHUNTERNEHMER.map((nu) => q.insertNachunternehmer(nu));
    const bereiche = legeEinheitenAn();
    legeBereichsleitungenAn(bereiche);
    const leitungen = legeObjektleitungenAn();
    const zufall = zufallsfolge(2026);
    for (const objekt of OBJEKTE) {
      const demo = { ...objekt, einheitId: bereiche[objekt.bereich], objektleitungId: leitungen[objekt.objektleitung] ?? null };
      anlegen(demo, { nuIds, protokollOrdner, zufall });
    }
  });

  console.log(styleText("green", `Demo-Daten (Ebenen, ${OBJEKTE.length} Objekte mit Anlagen, Nachunternehmer, Protokoll-Historie) angelegt.`));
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

// Erfundene Kolleginnen und Kollegen: eigener Demo-Zugang (demo-daten.js), alle E-Mails abgeschaltet
function legeObjektleitungenAn() {
  const keineMails = JSON.stringify(Object.fromEntries(Object.keys(BENACHRICHTIGUNGEN).map((k) => [k, false])));
  return Object.fromEntries(
    Object.entries(OBJEKTLEITUNGEN).map(([schluessel, { name, email, passwort }]) => {
      const id = q.insertBenutzer({ name, email, passwortHash: hashPasswort(passwort) });
      q.insertRolle({ benutzerId: id, rolle: "objektleitung" });
      q.upsertEinstellungen(id, { vorwarnungMonate: VORWARNUNG_STANDARD_MONATE, benachrichtigungen: keineMails });
      return [schluessel, id];
    }),
  );
}

// Erfundene Bereichsleitungen wie die Objektleitungen: eigener Demo-Zugang, keine Mails
function legeBereichsleitungenAn(bereiche) {
  const keineMails = JSON.stringify(Object.fromEntries(Object.keys(BENACHRICHTIGUNGEN).map((k) => [k, false])));
  for (const [slug, { name, email, passwort }] of Object.entries(BEREICHSLEITUNGEN)) {
    if (!bereiche[slug]) continue;
    const id = q.insertBenutzer({ name, email, passwortHash: hashPasswort(passwort) });
    q.insertRolle({ benutzerId: id, rolle: "bereichsleitung", einheitId: bereiche[slug] });
    q.upsertEinstellungen(id, { vorwarnungMonate: VORWARNUNG_STANDARD_MONATE, benachrichtigungen: keineMails });
  }
}

function anlegen(objekt, { nuIds, protokollOrdner, zufall }) {
  const { name, monateZurueck, positionen, stammdaten = {} } = objekt;
  const d = new Date();
  const planStart = isoDatum(new Date(d.getFullYear(), d.getMonth() - monateZurueck, 1));
  const objektId = q.insertObjekt({ ...objekt, planStart, portalToken: crypto.randomBytes(16).toString("hex") });

  const heute = heuteIso();
  const anlaufBis = plusMonate(heute, -5);
  const { anlauf = 1 } = EINHEITEN.bereiche.find((b) => b.slug === objekt.bereich);
  const letzterBericht = new Map(); // posNr → { protokollId, positionId, eingegangen }
  let zaehler = 0;

  const ablegen = ({ nr, ...bericht }) => {
    const pfad = path.join(protokollOrdner, `demo-${objektId}-${nr}.txt`);
    fs.writeFileSync(pfad, bericht.text, "utf8");
    return insertBericht({ ...bericht, objektId, pfad });
  };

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
    const versatz = roh.fristVorMonaten === undefined ? index : modulo(monateZurueck - roh.fristVorMonaten, p.zyklusMonate);
    erzeugeTermine(positionId, planStart, p.zyklusMonate, versatz, letzte);

    // Vergangene Termine nachweisen, bis auf den jeweils letzten bei „offen“
    const { spaet, luecken } = ZUVERLAESSIGKEIT[roh.nu ?? "intern"];
    const vergangen = q.getTermineByPosition(positionId).filter((t) => t.faellig_am < heute);
    vergangen.forEach((termin, i) => {
      if (i === vergangen.length - 1 && roh.offen) return;

      // Durchgeführt wird ein paar Tage vor der Frist. Der Bericht kommt zwei Tage danach oder erst nach der Frist:
      // genau diese Lücke zwischen Arbeit und Nachweis soll PROOFM sichtbar machen.
      const durchgefuehrt = plusTage(termin.faellig_am, -(3 + (zaehler % 9)));
      const anteilSpaet = termin.faellig_am < anlaufBis ? spaet * anlauf : spaet;
      const spielraum = Math.min(55, tageZwischen(termin.faellig_am, heute) - 1); // Eingang spätestens gestern
      const verzug = 1 + Math.floor(zufall() * spielraum);
      const istSpaet = zufall() < anteilSpaet && spielraum > 0;
      const eingegangen = istSpaet ? plusTage(termin.faellig_am, verzug) : plusTage(durchgefuehrt, 2);
      const manuell = zaehler % 6 === 5; // ein Teil wurde per Hand bestätigt → realistischer Automatisierungsgrad
      const protokollId = ablegen({
        nr: termin.id,
        dateiname: `Protokoll_${roh.posNr}_${durchgefuehrt}.txt`,
        text: demoProtokoll(name, { ...roh, art: p.art }, durchgefuehrt, zufall() < luecken),
        firma: NACHUNTERNEHMER[roh.nu]?.firma,
        eingegangen: `${eingegangen} 09:${String(10 + (zaehler % 50)).padStart(2, "0")}:00`,
        durchgefuehrt,
        terminId: termin.id,
        konfidenz: manuell ? 1 : 0.95,
        zuordnung: manuell ? "manuell" : "auto",
      });
      q.setTerminNachgewiesen(termin.id, protokollId, durchgefuehrt);
      planeFolgetermine(positionId);
      letzterBericht.set(roh.posNr, { protokollId, positionId, eingegangen });
      zaehler++;
    });
  });

  for (const mangel of objekt.maengel || []) legeMangelAn(mangel, letzterBericht.get(mangel.posNr), objekt);
  if (objekt.prueffall) legePrueffallAn(objekt.prueffall, objektId, ablegen);
}

// Eigenes INSERT statt q.insertProtokoll, weil die Historie ein zurückliegendes Eingangsdatum braucht
function insertBericht({ objektId, dateiname, pfad, text, firma, eingegangen, durchgefuehrt, terminId, konfidenz, zuordnung, vorschlaege }) {
  return db
    .prepare(
      `INSERT INTO protokolle (objekt_id, nummer, dateiname, pfad, mimetype, text, quelle, absender, eingegangen_am, durchfuehrung_am,
                               termin_id, konfidenz, zuordnung, vorschlaege, methode, pflichtangaben)
       VALUES (?, ?, ?, ?, 'text/plain', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'regel', ?)`,
    )
    .run(
      objektId,
      q.naechsteNummer("protokolle", "PR", eingegangen.slice(0, 4)),
      dateiname,
      pfad,
      text,
      firma ? "portal" : "intern",
      firma ?? null,
      eingegangen,
      durchgefuehrt,
      terminId ?? null,
      konfidenz,
      zuordnung,
      vorschlaege ? JSON.stringify(vorschlaege) : null,
      JSON.stringify(pruefePflichtangaben(text, { datum: durchgefuehrt })),
    ).lastInsertRowid;
}

// Mangel mit Verlauf: gemeldet mit dem Eingang des Berichts, danach ein Eintrag je Stufe, verteilt auf die letzten seitTagen Tage
function legeMangelAn({ beschreibung, kategorie, stufe, seitTagen, fristInTagen, angebotEur }, { protokollId, positionId, eingegangen }, objekt) {
  const heute = heuteIso();
  const id = q.insertMangel(protokollId, positionId, beschreibung);
  const bis = STUFEN.indexOf(stufe);
  const am = (i) => {
    const tag = i === 0 ? eingegangen : plusTage(heute, -seitTagen + Math.floor((i * seitTagen) / (bis + 1)));
    return `${tag > eingegangen ? tag : eingegangen} 10:00:00`;
  };
  q.updateMangel(id, {
    status: stufe,
    verantwortlich: OBJEKTLEITUNGEN[objekt.objektleitung]?.name ?? null,
    frist: plusTage(heute, fristInTagen),
    kategorie,
    angebot_eur: angebotEur ?? null,
    freigegeben_am: null,
    freigegeben_von: null,
  });
  for (let i = 1; i <= bis; i++) {
    const { notiz } = pruefeWechsel({ status: STUFEN[i - 1], angebot_eur: 0 }, STUFEN[i], Infinity);
    q.insertMangelHistorie(id, { status: STUFEN[i], notiz });
  }
  db.prepare(`UPDATE maengel SET erstellt_am = ? WHERE id = ?`).run(am(0), id);
  q.getMangelHistorie(id)
    .reverse()
    .forEach((h, i) => db.prepare(`UPDATE maengel_historie SET am = ? WHERE id = ?`).run(am(i), h.id));
}

// Prüffall: Vorschläge und Gründe kommen aus der echten Nachweis-Engine
function legePrueffallAn({ tage, nu, dateiname, text: zeilen }, objektId, ablegen) {
  const eingegangen = plusTage(heuteIso(), -tage);
  const durchgefuehrt = plusTage(eingegangen, -2);
  const [jahr, monat, tag] = durchgefuehrt.split("-");
  const text = zeilen.join("\n").replace("{datum}", `${tag}.${monat}.${jahr}`);
  const { konfidenz, vorschlaege } = ordneZu(analysiereText(text), q.getOffeneTermineByObjekt(objektId));
  ablegen({
    nr: "prueffall",
    dateiname,
    text,
    firma: NACHUNTERNEHMER[nu].firma,
    eingegangen: `${eingegangen} 11:20:00`,
    durchgefuehrt,
    konfidenz,
    zuordnung: "pruefen",
    vorschlaege,
  });
}

const modulo = (n, m) => ((n % m) + m) % m;

// Feste Zufallsfolge (mulberry32): Jeder Start erzeugt dieselben Demo-Daten
function zufallsfolge(startwert) {
  let a = startwert;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const kalibriertAm = (iso) => plusMonate(iso, -5).slice(0, 7).split("-").reverse().join("/");

// mitLuecke: Die Unterschrift fehlt, der häufigste Fehler in echten Berichten
function demoProtokoll(objektName, p, datum, mitLuecke) {
  const [j, m, t] = datum.split("-");
  const kontakt = NACHUNTERNEHMER[p.nu]?.ansprechpartner ?? "Technik-Team";
  return [
    p.art === "sv_pruefung" ? `Prüfbericht` : `Wartungsprotokoll`,
    `Objekt: ${objektName}`,
    `LV-Pos. ${p.posNr} – ${p.anlage}`,
    `Leistung: ${p.leistung}`,
    `Grundlage: ${p.norm}`,
    `Prüfdatum: ${t}.${m}.${j}`,
    `Prüfer: ${kontakt}`,
    ...(p.gewerk === "Elektro" ? [`Messgerät: Installationstester, kalibriert ${kalibriertAm(datum)}`] : []),
    ``,
    `Ergebnis: Anlage betriebsbereit.`,
    `Mängel: keine`,
    ``,
    `Unterschrift: ${mitLuecke ? "______________" : kontakt}`,
  ].join("\n");
}
