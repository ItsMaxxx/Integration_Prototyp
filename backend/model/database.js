"use strict";

import { DatabaseSync } from "node:sqlite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { styleText } from "node:util";

// node:sqlite ist in Node eingebaut → keine native Kompilierung (sqlite3) im Docker-Image nötig.
// Die API ist synchron; bei einem Prototypen mit einem Nutzer ist das unkritisch.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(__dirname, "schema.sql");
const dbPath = path.resolve(process.env.DB_PATH);

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const dbExisted = fs.existsSync(dbPath);

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON;");

// Es gibt keine Migrationen. Eine Datenbank aus einer älteren Version würde mit CREATE ... IF NOT EXISTS
// unbemerkt ihre alten Tabellen behalten; deshalb hier lieber mit einer klaren Anleitung abbrechen.
export const SCHEMA_VERSION = 3;
if (dbExisted) {
  const hatTabellen = db.prepare(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'objekte'`).get().n > 0;
  const version = db.prepare("PRAGMA user_version").get().user_version;
  if (hatTabellen && version < SCHEMA_VERSION) {
    const meldung =
      `Die Datenbank ${dbPath} hat Schema v${version || 1}, PROOFM braucht Schema v${SCHEMA_VERSION}. ` +
      `Bitte zurücksetzen: Docker → "docker compose down -v", lokal → Ordner backend/data löschen. ` +
      `Beim nächsten Start werden Demo-Benutzer und Demo-Daten neu angelegt.`;
    console.error(styleText("red", meldung));
    throw new Error(meldung);
  }
}

// Schema ist idempotent (CREATE ... IF NOT EXISTS) und wird bei jedem Start ausgeführt
try {
  db.exec(fs.readFileSync(schemaPath, "utf8"));
  console.log(
    styleText(
      "green",
      dbExisted
        ? `SQLite-Verbindung zu ${dbPath} hergestellt.`
        : `Neue SQLite-Datenbank unter ${dbPath} aus schema.sql angelegt.`,
    ),
  );
} catch (err) {
  console.error(styleText("red", "Fehler beim Initialisieren aus schema.sql: " + err.message));
  throw err;
}

// Hilfsfunktion: Transaktion um mehrere Statements
export function transaction(fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// Lesbare Kennungen wie PR-2026-0187 oder M-2026-0141: laufende Nummer je Präfix und Jahr
export function naechsteNummer(tabelle, praefix, jahr) {
  if (!["protokolle", "maengel"].includes(tabelle)) throw new Error(`Keine Nummern für ${tabelle}`);
  const { hoechste } = db
    .prepare(`SELECT MAX(CAST(substr(nummer, ?) AS INTEGER)) AS hoechste FROM ${tabelle} WHERE nummer LIKE ?`)
    .get(praefix.length + 7, `${praefix}-${jahr}-%`);
  return `${praefix}-${jahr}-${String((hoechste || 0) + 1).padStart(4, "0")}`;
}

// Filter auf eine Menge von Objekten (Sichtbarkeit je Rolle, Ebene). null = ohne Einschränkung (nur intern, z. B. E-Mail-Job)
const nurObjekte = (spalte, objektIds) => (objektIds ? `${spalte} IN (SELECT value FROM json_each(?))` : "1 = 1");
const idParameter = (objektIds) => (objektIds ? [JSON.stringify(objektIds)] : []);

const aktuellesJahr = () => new Date().getFullYear();

// ---------------------------------------------------------------------------
// Einheiten (Unternehmen › Niederlassung › Bereich)
// ---------------------------------------------------------------------------

export const insertEinheit = ({ parentId, typ, name, slug, zielQuote, freigabeGrenzeEur, eingreifenUnter, prueffallTage }) =>
  db
    .prepare(`INSERT INTO einheiten (parent_id, typ, name, slug, ziel_quote, freigabe_grenze_eur, eingreifen_unter, prueffall_tage)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(parentId ?? null, typ, name, slug, zielQuote ?? null, freigabeGrenzeEur ?? null, eingreifenUnter ?? null, prueffallTage ?? null)
    .lastInsertRowid;

export const updateEinheitZiele = (id, { zielQuote, freigabeGrenzeEur, eingreifenUnter, prueffallTage }) =>
  db
    .prepare(`UPDATE einheiten SET ziel_quote = ?, freigabe_grenze_eur = ?, eingreifen_unter = ?, prueffall_tage = ? WHERE id = ?`)
    .run(zielQuote, freigabeGrenzeEur, eingreifenUnter, prueffallTage, id).changes;

export const getEinheitBySlug = (parentId, typ, slug) =>
  db
    .prepare(`SELECT id, parent_id, typ, name, slug FROM einheiten WHERE parent_id IS ? AND typ = ? AND slug = ?`)
    .get(parentId ?? null, typ, slug);

export const getNiederlassungBySlug = (slug) =>
  db.prepare(`SELECT id, parent_id, typ, name, slug FROM einheiten WHERE typ = 'niederlassung' AND slug = ?`).get(slug);

export const getErsterBereich = () => db.prepare(`SELECT id FROM einheiten WHERE typ = 'bereich' ORDER BY id LIMIT 1`).get();

export const getAlleEinheiten = () =>
  db.prepare(`SELECT id, parent_id, typ, name, slug, ziel_quote, freigabe_grenze_eur, eingreifen_unter, prueffall_tage FROM einheiten ORDER BY name`).all();

// ---------------------------------------------------------------------------
// Benutzer
// ---------------------------------------------------------------------------

// Query für: Login
export const getBenutzerByEmail = (email) =>
  db.prepare(`SELECT id, email, passwort_hash, name FROM benutzer WHERE email = ?`).get(email);

export const countBenutzer = () => db.prepare(`SELECT COUNT(*) AS anzahl FROM benutzer`).get().anzahl;

export const getAlleBenutzer = () => db.prepare(`SELECT id, email, name FROM benutzer ORDER BY id`).all();

export const insertBenutzer = ({ email, passwortHash, name }) =>
  db.prepare(`INSERT INTO benutzer (email, passwort_hash, name) VALUES (?, ?, ?)`).run(email, passwortHash, name).lastInsertRowid;

// Rollen einer Person; die erste gilt nach der Anmeldung
export const getRollen = (benutzerId) =>
  db
    .prepare(
      `SELECT r.id, r.rolle, r.einheit_id, e.name AS einheit_name
       FROM benutzer_rollen r LEFT JOIN einheiten e ON e.id = r.einheit_id WHERE r.benutzer_id = ? ORDER BY r.id`,
    )
    .all(benutzerId);

export const insertRolle = ({ benutzerId, rolle, einheitId }) =>
  db.prepare(`INSERT INTO benutzer_rollen (benutzer_id, rolle, einheit_id) VALUES (?, ?, ?)`).run(benutzerId, rolle, einheitId ?? null)
    .lastInsertRowid;

// Bereichsleitungen je Einheit (für die Niederlassung: wer ist Ansprechpartner eines Bereichs)
export const getBereichsleitungen = () =>
  db
    .prepare(
      `SELECT r.einheit_id, b.id AS benutzer_id, b.name, b.email
       FROM benutzer_rollen r JOIN benutzer b ON b.id = r.benutzer_id
       WHERE r.rolle = 'bereichsleitung' ORDER BY r.id`,
    )
    .all();

// Alle Objektleitungen mit ihrem Objekt (null = frei). Hat jemand mehrere, erscheint jedes in einer eigenen Zeile.
export const getObjektleitungen = () =>
  db
    .prepare(
      `SELECT b.id, b.name, b.email, o.id AS objekt_id, o.name AS objekt_name
       FROM benutzer b JOIN benutzer_rollen r ON r.benutzer_id = b.id AND r.rolle = 'objektleitung'
       LEFT JOIN objekte o ON o.objektleitung_id = b.id ORDER BY b.name, o.name`,
    )
    .all();

export const getEinstellungen = (benutzerId) =>
  db
    .prepare(
      `SELECT benutzer_id, vorwarnung_monate, vorwarnung_wartung_monate, benachrichtigungen, startseite
       FROM benutzer_einstellungen WHERE benutzer_id = ?`,
    )
    .get(benutzerId);

export const upsertEinstellungen = (benutzerId, { vorwarnungMonate, vorwarnungWartungMonate, benachrichtigungen, startseite }) =>
  db
    .prepare(
      `INSERT INTO benutzer_einstellungen (benutzer_id, vorwarnung_monate, vorwarnung_wartung_monate, benachrichtigungen, startseite)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(benutzer_id) DO UPDATE SET vorwarnung_monate = excluded.vorwarnung_monate,
         vorwarnung_wartung_monate = excluded.vorwarnung_wartung_monate,
         benachrichtigungen = excluded.benachrichtigungen, startseite = excluded.startseite`,
    )
    .run(benutzerId, vorwarnungMonate, vorwarnungWartungMonate ?? null, benachrichtigungen ?? null, startseite ?? null).changes;

// ---------------------------------------------------------------------------
// Objekte
// ---------------------------------------------------------------------------

const OBJEKT_SELECT = `
  SELECT o.id, o.einheit_id, o.objektleitung_id, o.name, o.slug, o.adresse, o.auftraggeber, o.plan_start,
         e.name AS bereich_name, e.slug AS bereich_slug, b.name AS objektleitung_name
  FROM objekte o
  LEFT JOIN einheiten e ON e.id = o.einheit_id
  LEFT JOIN benutzer b ON b.id = o.objektleitung_id`;

export const getAlleObjekte = (objektIds = null) =>
  db.prepare(`${OBJEKT_SELECT} WHERE ${nurObjekte("o.id", objektIds)} ORDER BY o.name`).all(...idParameter(objektIds));

export const getObjektById = (id) => db.prepare(`${OBJEKT_SELECT} WHERE o.id = ?`).get(id);

export const getObjektBySlug = (einheitId, slug) => db.prepare(`${OBJEKT_SELECT} WHERE o.einheit_id = ? AND o.slug = ?`).get(einheitId, slug);

export const getAnlageBySlug = (objektId, slug) => db.prepare(`SELECT * FROM anlagen WHERE objekt_id = ? AND slug = ?`).get(objektId, slug);

// Der Upload-Link steht nicht in OBJEKT_SELECT: Nur die Objektleitung braucht ihn (routes/objekte.js)
export const getPortalToken = (objektId) => db.prepare(`SELECT portal_token FROM objekte WHERE id = ?`).get(objektId)?.portal_token ?? null;

export const getObjektByPortalToken = (token) =>
  db.prepare(`SELECT id, name, adresse, auftraggeber FROM objekte WHERE portal_token = ?`).get(token);

// Slugs der Objekte, die sich eine Einheit teilen (für eindeutige Adressen)
export const getObjektSlugs = (einheitId) =>
  db
    .prepare(`SELECT slug FROM objekte WHERE einheit_id IS ?`)
    .all(einheitId ?? null)
    .map((r) => r.slug);

export const insertObjekt = ({ einheitId, objektleitungId, name, slug, adresse, auftraggeber, planStart, portalToken }) =>
  db
    .prepare(
      `INSERT INTO objekte (einheit_id, objektleitung_id, name, slug, adresse, auftraggeber, plan_start, portal_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(einheitId ?? null, objektleitungId ?? null, name, slug, adresse, auftraggeber, planStart, portalToken).lastInsertRowid;

export const setObjektleitung = (objektId, benutzerId) =>
  db.prepare(`UPDATE objekte SET objektleitung_id = ? WHERE id = ?`).run(benutzerId, objektId).changes;

export const deleteObjekt = (id) => db.prepare(`DELETE FROM objekte WHERE id = ?`).run(id).changes;

// Zähler je Objekt für Listen, Banner und die Zahlen an Reitern und Seitenleiste
export const getZaehlerJeObjekt = (objektIds = null) =>
  db
    .prepare(
      `SELECT o.id AS objekt_id,
              (SELECT COUNT(*) FROM anlagen a WHERE a.objekt_id = o.id) AS anlagen,
              (SELECT COUNT(*) FROM protokolle pr WHERE pr.objekt_id = o.id AND pr.zuordnung = 'pruefen') AS prueffaelle,
              (SELECT COUNT(*) FROM maengel m JOIN protokolle pr ON pr.id = m.protokoll_id
                WHERE pr.objekt_id = o.id AND m.status <> 'nachpruefung') AS maengel_offen,
              (SELECT COUNT(*) FROM maengel m JOIN protokolle pr ON pr.id = m.protokoll_id
                WHERE pr.objekt_id = o.id AND m.status = 'freigabe') AS maengel_freigabe,
              (SELECT COUNT(*) FROM maengel m JOIN protokolle pr ON pr.id = m.protokoll_id
                WHERE pr.objekt_id = o.id AND m.status NOT IN ('behoben', 'freimeldung', 'nachpruefung')
                  AND m.kategorie = 'erheblicher Mangel') AS sicherheitsmaengel
       FROM objekte o WHERE ${nurObjekte("o.id", objektIds)}`,
    )
    .all(...idParameter(objektIds));

// ---------------------------------------------------------------------------
// Anlagen
// ---------------------------------------------------------------------------

export const insertAnlage = (a) =>
  db
    .prepare(
      `INSERT INTO anlagen (objekt_id, bezeichnung, slug, gewerk, standort, equipment_nr, hersteller, baujahr,
                            pruforganisation, ansprechpartner, stichworte)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      a.objektId,
      a.bezeichnung,
      a.slug,
      a.gewerk ?? null,
      a.standort ?? null,
      a.equipmentNr ?? null,
      a.hersteller ?? null,
      a.baujahr ?? null,
      a.pruforganisation ?? null,
      a.ansprechpartner ?? null,
      a.stichworte ?? null,
    ).lastInsertRowid;

export const getAnlagenByObjekt = (objektId) =>
  db
    .prepare(
      `SELECT a.*,
              (SELECT COUNT(*) FROM positionen p WHERE p.anlage_id = a.id) AS anzahl_leistungen,
              (SELECT MIN(t.faellig_am) FROM termine t JOIN positionen p ON p.id = t.position_id
                WHERE p.anlage_id = a.id AND t.status = 'offen') AS naechste_frist
       FROM anlagen a WHERE a.objekt_id = ? ORDER BY a.bezeichnung`,
    )
    .all(objektId);

export const getAnlageById = (id) => db.prepare(`SELECT * FROM anlagen WHERE id = ?`).get(id);

export const updateAnlage = (id, a) =>
  db
    .prepare(
      `UPDATE anlagen SET bezeichnung = ?, gewerk = ?, standort = ?, equipment_nr = ?, hersteller = ?, baujahr = ?,
                          pruforganisation = ?, ansprechpartner = ?, stichworte = ? WHERE id = ?`,
    )
    .run(a.bezeichnung, a.gewerk, a.standort, a.equipment_nr, a.hersteller, a.baujahr, a.pruforganisation, a.ansprechpartner, a.stichworte, id)
    .changes;

export const updatePositionVorwarnung = (id, vorwarnungTage) =>
  db.prepare(`UPDATE positionen SET vorwarnung_tage = ? WHERE id = ?`).run(vorwarnungTage, id).changes;

// Anlagen ohne Leistung entfernen (z. B. nachdem die letzte Position gelöscht wurde)
export const deleteLeereAnlagen = (objektId) =>
  db
    .prepare(`DELETE FROM anlagen WHERE objekt_id = ? AND NOT EXISTS (SELECT 1 FROM positionen p WHERE p.anlage_id = anlagen.id)`)
    .run(objektId).changes;

// ---------------------------------------------------------------------------
// Nachunternehmer
// ---------------------------------------------------------------------------

export const getAlleNachunternehmer = () =>
  db.prepare(`SELECT id, firma, ansprechpartner, email, telefon, konditionen FROM nachunternehmer ORDER BY firma`).all();

// Firmen mit der Zahl ihrer Leistungen in den übergebenen Objekten (eigene) und insgesamt (gesamt)
// gesamt/eigene: Leistungen der Firma (alle bzw. in den sichtbaren Objekten). einsatz_*: dazu ihre Zugangscodes zur
// Upload-Seite; eine Firma, die nur einen Code in einem fremden Objekt hat, gilt damit nicht als „neu“.
export const getNachunternehmerMitEinsatz = (objektIds) =>
  db
    .prepare(
      `SELECT n.id, n.firma, n.ansprechpartner, n.email, n.telefon, n.konditionen,
              (SELECT COUNT(*) FROM positionen p WHERE p.nachunternehmer_id = n.id) AS gesamt,
              (SELECT COUNT(*) FROM positionen p WHERE p.nachunternehmer_id = n.id AND ${nurObjekte("p.objekt_id", objektIds)}) AS eigene,
              (SELECT COUNT(*) FROM portal_zugaenge z WHERE z.nachunternehmer_id = n.id) AS zugaenge_gesamt,
              (SELECT COUNT(*) FROM portal_zugaenge z WHERE z.nachunternehmer_id = n.id AND ${nurObjekte("z.objekt_id", objektIds)}) AS zugaenge_eigene
       FROM nachunternehmer n ORDER BY n.firma`,
    )
    .all(...idParameter(objektIds), ...idParameter(objektIds))
    .map((n) => ({ ...n, einsatz_gesamt: n.gesamt + n.zugaenge_gesamt, einsatz_eigene: n.eigene + n.zugaenge_eigene }));

export const insertNachunternehmer = ({ firma, ansprechpartner, email, telefon, konditionen }) =>
  db
    .prepare(`INSERT INTO nachunternehmer (firma, ansprechpartner, email, telefon, konditionen) VALUES (?, ?, ?, ?, ?)`)
    .run(firma, ansprechpartner ?? null, email ?? null, telefon ?? null, konditionen ?? null).lastInsertRowid;

export const updateNachunternehmer = (id, { firma, ansprechpartner, email, telefon, konditionen }) =>
  db
    .prepare(`UPDATE nachunternehmer SET firma = ?, ansprechpartner = ?, email = ?, telefon = ?, konditionen = ? WHERE id = ?`)
    .run(firma, ansprechpartner ?? null, email ?? null, telefon ?? null, konditionen ?? null, id).changes;

export const deleteNachunternehmer = (id) => db.prepare(`DELETE FROM nachunternehmer WHERE id = ?`).run(id).changes;

// ---------------------------------------------------------------------------
// LV-Dokumente & Positionen
// ---------------------------------------------------------------------------

export const insertLvDokument = ({ objektId, dateiname, pfad, methode }) =>
  db
    .prepare(`INSERT INTO lv_dokumente (objekt_id, dateiname, pfad, methode) VALUES (?, ?, ?, ?)`)
    .run(objektId, dateiname, pfad, methode).lastInsertRowid;

export const getLvDokumenteByObjekt = (objektId) =>
  db
    .prepare(
      `SELECT d.id, d.dateiname, d.methode, d.importiert_am,
              (SELECT COUNT(*) FROM positionen p WHERE p.lv_dokument_id = d.id) AS anzahl_positionen
       FROM lv_dokumente d WHERE d.objekt_id = ? ORDER BY d.importiert_am DESC`,
    )
    .all(objektId);

export const insertPosition = (p) =>
  db
    .prepare(
      `INSERT INTO positionen (objekt_id, anlage_id, lv_dokument_id, pos_nr, art, gewerk, leistung, norm, zyklus_monate,
                               vorwarnung_tage, letzte_durchfuehrung_am, preis, verantwortung, kostenstelle,
                               nachunternehmer_id, stichworte)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      p.objektId,
      p.anlageId,
      p.lvDokumentId ?? null,
      p.posNr ?? null,
      p.art ?? "wartung",
      p.gewerk ?? null,
      p.leistung ?? null,
      p.norm ?? null,
      p.zyklusMonate,
      p.vorwarnungTage ?? null,
      p.letzteDurchfuehrungAm ?? null,
      p.preis ?? null,
      p.verantwortung ?? "intern",
      p.kostenstelle ?? null,
      p.nachunternehmerId ?? null,
      p.stichworte ?? null,
    ).lastInsertRowid;

// `anlage` bleibt als Feld erhalten (Bezeichnung der Anlage), damit bestehende Ansichten weiter funktionieren
export const getPositionenByObjekt = (objektId) =>
  db
    .prepare(
      `SELECT p.*, a.bezeichnung AS anlage, a.slug AS anlage_slug, a.equipment_nr, n.firma AS nachunternehmer_firma
       FROM positionen p
       JOIN anlagen a ON a.id = p.anlage_id
       LEFT JOIN nachunternehmer n ON n.id = p.nachunternehmer_id
       WHERE p.objekt_id = ? ORDER BY p.pos_nr, p.id`,
    )
    .all(objektId);

export const getPositionById = (id) =>
  db
    .prepare(`SELECT p.*, o.plan_start FROM positionen p JOIN objekte o ON o.id = p.objekt_id WHERE p.id = ?`)
    .get(id);

export const setLetzteDurchfuehrung = (positionId, datum) =>
  db.prepare(`UPDATE positionen SET letzte_durchfuehrung_am = ? WHERE id = ?`).run(datum, positionId).changes;

// Nur die Disposition (intern/extern) ist im Prototyp editierbar
export const updatePositionDisposition = (id, { verantwortung, kostenstelle, nachunternehmerId }) =>
  db
    .prepare(`UPDATE positionen SET verantwortung = ?, kostenstelle = ?, nachunternehmer_id = ? WHERE id = ?`)
    .run(verantwortung, kostenstelle ?? null, nachunternehmerId ?? null, id).changes;

export const deletePosition = (id) => db.prepare(`DELETE FROM positionen WHERE id = ?`).run(id).changes;

// ---------------------------------------------------------------------------
// Termine (Jahresplan)
// ---------------------------------------------------------------------------

export const insertTermin = (positionId, faelligAm) =>
  db.prepare(`INSERT INTO termine (position_id, faellig_am) VALUES (?, ?)`).run(positionId, faelligAm).lastInsertRowid;

// Alle Termine inkl. Positions-, Anlagen- und Objektdaten (Basis für Ampel, Vorschau, Dashboard, Matching)
const TERMIN_SELECT = `
  SELECT t.id, t.position_id, t.faellig_am, t.status, t.protokoll_id, t.nachgewiesen_am, date(pn.eingegangen_am) AS nachweis_eingang,
         p.objekt_id, p.anlage_id, p.pos_nr, p.art, COALESCE(p.gewerk, a.gewerk) AS gewerk, p.leistung, p.norm, p.zyklus_monate,
         p.vorwarnung_tage, p.letzte_durchfuehrung_am, p.verantwortung, p.kostenstelle, p.nachunternehmer_id, p.stichworte,
         a.bezeichnung AS anlage, a.slug AS anlage_slug, a.equipment_nr,
         n.firma AS nachunternehmer_firma, o.name AS objekt_name
  FROM termine t
  JOIN positionen p ON p.id = t.position_id
  JOIN anlagen a ON a.id = p.anlage_id
  JOIN objekte o ON o.id = p.objekt_id
  LEFT JOIN nachunternehmer n ON n.id = p.nachunternehmer_id
  LEFT JOIN protokolle pn ON pn.id = t.protokoll_id`;

export const getTermineByObjekt = (objektId) =>
  db.prepare(`${TERMIN_SELECT} WHERE p.objekt_id = ? ORDER BY t.faellig_am, p.pos_nr`).all(objektId);

export const getAlleTermine = (objektIds = null) =>
  db.prepare(`${TERMIN_SELECT} WHERE ${nurObjekte("p.objekt_id", objektIds)} ORDER BY t.faellig_am`).all(...idParameter(objektIds));

export const getOffeneTermineByObjekt = (objektId) =>
  db.prepare(`${TERMIN_SELECT} WHERE p.objekt_id = ? AND t.status = 'offen' ORDER BY t.faellig_am`).all(objektId);

export const getTerminById = (id) => db.prepare(`${TERMIN_SELECT} WHERE t.id = ?`).get(id);

// Ein Bericht kann mehrere Termine nachweisen („Gilt für beide Anlagen“)
export const getTermineByProtokoll = (protokollId) =>
  db.prepare(`${TERMIN_SELECT} WHERE t.protokoll_id = ? ORDER BY t.faellig_am`).all(protokollId);

export const getTermineByPosition = (positionId) =>
  db.prepare(`${TERMIN_SELECT} WHERE t.position_id = ? ORDER BY t.faellig_am`).all(positionId);

// Für den rollierenden Folgetermin: Frist eines offenen Termins verschieben bzw. überzählige Termine entfernen
export const updateTerminFrist = (id, faelligAm) =>
  db.prepare(`UPDATE termine SET faellig_am = ? WHERE id = ? AND status = 'offen'`).run(faelligAm, id).changes;

export const deleteTermin = (id) => db.prepare(`DELETE FROM termine WHERE id = ? AND status = 'offen'`).run(id).changes;

export const setTerminNachgewiesen = (terminId, protokollId, nachgewiesenAm) =>
  db
    .prepare(`UPDATE termine SET status = 'nachgewiesen', protokoll_id = ?, nachgewiesen_am = ? WHERE id = ?`)
    .run(protokollId, nachgewiesenAm, terminId).changes;

export const setTerminOffen = (terminId) =>
  db
    .prepare(`UPDATE termine SET status = 'offen', protokoll_id = NULL, nachgewiesen_am = NULL WHERE id = ?`)
    .run(terminId).changes;

// ---------------------------------------------------------------------------
// Protokolle
// ---------------------------------------------------------------------------

export const insertProtokoll = (p) =>
  db
    .prepare(
      `INSERT INTO protokolle (objekt_id, nummer, dateiname, pfad, mimetype, text, quelle, absender)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      p.objektId,
      naechsteNummer("protokolle", "PR", aktuellesJahr()),
      p.dateiname,
      p.pfad,
      p.mimetype ?? null,
      p.text ?? null,
      p.quelle,
      p.absender ?? null,
    ).lastInsertRowid;

export const updateProtokollZuordnung = (id, { terminId, konfidenz, zuordnung, vorschlaege, durchfuehrungAm, methode }) =>
  db
    .prepare(
      `UPDATE protokolle SET termin_id = ?, konfidenz = ?, zuordnung = ?, vorschlaege = ?,
                             durchfuehrung_am = COALESCE(?, durchfuehrung_am), methode = COALESCE(?, methode)
       WHERE id = ?`,
    )
    .run(terminId ?? null, konfidenz ?? null, zuordnung, vorschlaege ?? null, durchfuehrungAm ?? null, methode ?? null, id)
    .changes;

const PROTOKOLL_SELECT = `
  SELECT pr.id, pr.nummer, pr.objekt_id, pr.dateiname, pr.mimetype, pr.quelle, pr.absender, pr.eingegangen_am,
         pr.durchfuehrung_am, pr.termin_id, pr.konfidenz, pr.zuordnung, pr.vorschlaege, pr.methode, pr.pflichtangaben,
         (SELECT json_group_array(json_object('id', an.id, 'dateiname', an.dateiname)) FROM protokoll_anhaenge an WHERE an.protokoll_id = pr.id) AS anhaenge,
         o.name AS objekt_name, t.faellig_am, p.pos_nr, p.art, a.bezeichnung AS anlage, a.id AS anlage_id, a.slug AS anlage_slug
  FROM protokolle pr
  JOIN objekte o ON o.id = pr.objekt_id
  LEFT JOIN termine t ON t.id = pr.termin_id
  LEFT JOIN positionen p ON p.id = t.position_id
  LEFT JOIN anlagen a ON a.id = p.anlage_id`;

export const getProtokolle = ({ objektId, objektIds = null, zuordnung } = {}) => {
  const where = [nurObjekte("pr.objekt_id", objektIds)];
  const params = [...idParameter(objektIds)];
  if (objektId) {
    where.push("pr.objekt_id = ?");
    params.push(objektId);
  }
  if (zuordnung) {
    where.push("pr.zuordnung = ?");
    params.push(zuordnung);
  }
  const sql = `${PROTOKOLL_SELECT} WHERE ${where.join(" AND ")} ORDER BY pr.eingegangen_am DESC, pr.id DESC`;
  return db.prepare(sql).all(...params);
};

export const getProtokollById = (id) => db.prepare(`SELECT * FROM protokolle WHERE id = ?`).get(id);

export const updatePflichtangaben = (id, pflichtangaben) =>
  db.prepare(`UPDATE protokolle SET pflichtangaben = ? WHERE id = ?`).run(JSON.stringify(pflichtangaben), id).changes;

// Upload-Seite: ein früherer Upload desselben Objekts, zu dem eine Seite nachgereicht wird
// Welche Firma einen Bericht über die Upload-Seite geschickt hat (nach ID, nicht nach Namen: Namen sind nicht eindeutig)
export const insertPortalEingang = (protokollId, nachunternehmerId) =>
  db.prepare(`INSERT INTO portal_eingaenge (protokoll_id, nachunternehmer_id) VALUES (?, ?)`).run(protokollId, nachunternehmerId);

export const getPortalEinsender = (protokollId) =>
  db.prepare(`SELECT nachunternehmer_id FROM portal_eingaenge WHERE protokoll_id = ?`).get(protokollId)?.nachunternehmer_id ?? null;

export const getPortalProtokoll = (objektId, nummer) =>
  db.prepare(`SELECT * FROM protokolle WHERE objekt_id = ? AND nummer = ? AND quelle = 'portal'`).get(objektId, nummer);

// Zugänge zur Upload-Seite (ein Zugangscode je Firma und Objekt, siehe portalModel.js)
export const getPortalZugaenge = (objektId) =>
  db
    .prepare(
      `SELECT z.nachunternehmer_id, n.firma, z.erstellt_am, b.name AS erstellt_von, z.gesperrt_am, z.zuletzt_genutzt
       FROM portal_zugaenge z
       JOIN nachunternehmer n ON n.id = z.nachunternehmer_id
       LEFT JOIN benutzer b ON b.id = z.erstellt_von
       WHERE z.objekt_id = ?
       ORDER BY n.firma`,
    )
    .all(objektId);

export const getAktivePortalZugaenge = (objektId) =>
  db
    .prepare(
      `SELECT z.id, z.nachunternehmer_id, n.firma, z.code_salz, z.code_hash
       FROM portal_zugaenge z JOIN nachunternehmer n ON n.id = z.nachunternehmer_id
       WHERE z.objekt_id = ? AND z.gesperrt_am IS NULL`,
    )
    .all(objektId);

// Neuer Code oder Erneuerung: ersetzt Salz und Hash und hebt eine Sperre auf
export const setzePortalZugang = ({ objektId, nachunternehmerId, salz, hash, benutzerId }) =>
  db
    .prepare(
      `INSERT INTO portal_zugaenge (objekt_id, nachunternehmer_id, code_salz, code_hash, erstellt_von) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (objekt_id, nachunternehmer_id) DO UPDATE SET
         code_salz = excluded.code_salz, code_hash = excluded.code_hash, erstellt_von = excluded.erstellt_von,
         erstellt_am = datetime('now'), gesperrt_am = NULL, zuletzt_genutzt = NULL`,
    )
    .run(objektId, nachunternehmerId, salz, hash, benutzerId ?? null);

export const sperrePortalZugang = (objektId, nachunternehmerId) =>
  db
    .prepare(`UPDATE portal_zugaenge SET gesperrt_am = datetime('now') WHERE objekt_id = ? AND nachunternehmer_id = ? AND gesperrt_am IS NULL`)
    .run(objektId, nachunternehmerId).changes;

export const markierePortalZugangGenutzt = (id) =>
  db.prepare(`UPDATE portal_zugaenge SET zuletzt_genutzt = datetime('now') WHERE id = ?`).run(id);

export const getNachunternehmerById = (id) => db.prepare(`SELECT id, firma FROM nachunternehmer WHERE id = ?`).get(id);

export const insertAnhang = ({ protokollId, dateiname, pfad, mimetype }) =>
  db.prepare(`INSERT INTO protokoll_anhaenge (protokoll_id, dateiname, pfad, mimetype) VALUES (?, ?, ?, ?)`).run(protokollId, dateiname, pfad, mimetype ?? null)
    .lastInsertRowid;

export const getAnhaenge = (protokollId) =>
  db.prepare(`SELECT id, dateiname, pfad, mimetype, eingegangen_am FROM protokoll_anhaenge WHERE protokoll_id = ? ORDER BY id`).all(protokollId);

export const getAnhangById = (id) =>
  db
    .prepare(`SELECT an.*, pr.objekt_id FROM protokoll_anhaenge an JOIN protokolle pr ON pr.id = an.protokoll_id WHERE an.id = ?`)
    .get(id);

export const deleteProtokoll = (id) => db.prepare(`DELETE FROM protokolle WHERE id = ?`).run(id).changes;

// Northstar: automatisch zugeordnete Nachweise je Kalenderwoche (letzte 8 Wochen)
export const getAutoZuordnungenProWoche = (objektIds = null) =>
  db
    .prepare(
      `SELECT strftime('%Y-W%W', eingegangen_am) AS woche,
              SUM(CASE WHEN zuordnung = 'auto' THEN 1 ELSE 0 END) AS automatisch,
              COUNT(*) AS gesamt
       FROM protokolle
       WHERE eingegangen_am >= datetime('now', '-56 days') AND ${nurObjekte("objekt_id", objektIds)}
       GROUP BY woche ORDER BY woche`,
    )
    .all(...idParameter(objektIds));

export const getZuordnungsStatistik = (objektIds = null) =>
  db
    .prepare(`SELECT zuordnung, COUNT(*) AS anzahl FROM protokolle WHERE ${nurObjekte("objekt_id", objektIds)} GROUP BY zuordnung`)
    .all(...idParameter(objektIds));

// Berichte je Firma: wie viele haben eine Lücke bei den Pflichtangaben? (nur Uploads über die Upload-Seite)
export const getPortalStatistik = (objektIds = null) =>
  db
    .prepare(
      `SELECT n.firma, COUNT(*) AS berichte, COUNT(json_extract(pr.pflichtangaben, '$.vollstaendig')) AS geprueft,
              SUM(CASE WHEN json_extract(pr.pflichtangaben, '$.vollstaendig') = 0 THEN 1 ELSE 0 END) AS mit_luecken
       FROM protokolle pr
       JOIN termine t ON t.protokoll_id = pr.id
       JOIN positionen p ON p.id = t.position_id
       JOIN nachunternehmer n ON n.id = p.nachunternehmer_id
       WHERE pr.quelle = 'portal' AND ${nurObjekte("pr.objekt_id", objektIds)}
       GROUP BY n.firma`,
    )
    .all(...idParameter(objektIds));

// ---------------------------------------------------------------------------
// Mängel
// ---------------------------------------------------------------------------

// Die Anlage ergibt sich aus der Position; ohne Position (Prüffall) bleibt sie leer
export const insertMangel = (protokollId, positionId, beschreibung) => {
  const id = db
    .prepare(
      `INSERT INTO maengel (nummer, protokoll_id, position_id, anlage_id, beschreibung)
       VALUES (?, ?, ?, (SELECT anlage_id FROM positionen WHERE id = ?), ?)`,
    )
    .run(naechsteNummer("maengel", "M", aktuellesJahr()), protokollId, positionId ?? null, positionId ?? null, beschreibung)
    .lastInsertRowid;
  insertMangelHistorie(id, { status: "gemeldet", notiz: "Aus Prüfbericht übernommen" });
  return id;
};

const MANGEL_SELECT = `
  SELECT m.*, pr.dateiname AS protokoll_datei, pr.objekt_id, o.name AS objekt_name, p.pos_nr,
         a.bezeichnung AS anlage, a.slug AS anlage_slug, b.name AS freigegeben_von_name
  FROM maengel m
  JOIN protokolle pr ON pr.id = m.protokoll_id
  JOIN objekte o ON o.id = pr.objekt_id
  LEFT JOIN positionen p ON p.id = m.position_id
  LEFT JOIN anlagen a ON a.id = m.anlage_id
  LEFT JOIN benutzer b ON b.id = m.freigegeben_von`;

// Offene zuerst, darunter nach Frist (ohne Frist zuletzt)
export const getMaengel = ({ objektId, objektIds = null } = {}) =>
  db
    .prepare(
      `${MANGEL_SELECT} WHERE ${nurObjekte("pr.objekt_id", objektIds)} ${objektId ? "AND pr.objekt_id = ?" : ""}
       ORDER BY m.status = 'nachpruefung', m.frist IS NULL, m.frist, m.id DESC`,
    )
    .all(...idParameter(objektIds), ...(objektId ? [objektId] : []));

export const getMangelById = (id) => db.prepare(`${MANGEL_SELECT} WHERE m.id = ?`).get(id);

export const getMangelHistorie = (mangelId) =>
  db
    .prepare(
      `SELECT h.id, h.status, h.am, h.notiz, b.name AS benutzer_name
       FROM maengel_historie h LEFT JOIN benutzer b ON b.id = h.benutzer_id WHERE h.mangel_id = ? ORDER BY h.id DESC`,
    )
    .all(mangelId);

export function insertMangelHistorie(mangelId, { status, benutzerId, notiz }) {
  db.prepare(`INSERT INTO maengel_historie (mangel_id, status, benutzer_id, notiz) VALUES (?, ?, ?, ?)`).run(
    mangelId,
    status,
    benutzerId ?? null,
    notiz ?? null,
  );
}

export const updateMangel = (id, m) =>
  db
    .prepare(
      `UPDATE maengel SET status = ?, verantwortlich = ?, frist = ?, kategorie = ?, angebot_eur = ?, freigegeben_am = ?, freigegeben_von = ?
       WHERE id = ?`,
    )
    .run(m.status, m.verantwortlich, m.frist, m.kategorie, m.angebot_eur, m.freigegeben_am, m.freigegeben_von, id).changes;

export const updateMangelPosition = (protokollId, positionId) =>
  db
    .prepare(
      `UPDATE maengel SET position_id = ?, anlage_id = (SELECT anlage_id FROM positionen WHERE id = ?) WHERE protokoll_id = ?`,
    )
    .run(positionId, positionId, protokollId).changes;

// ---------------------------------------------------------------------------
// Erinnerungen (Leitung → Objektleitung, E-Mail-Job)
// ---------------------------------------------------------------------------

export const insertErinnerung = ({ art, empfaengerId, vonId, terminId, protokollId, schluessel }) =>
  db
    .prepare(`INSERT INTO erinnerungen (art, empfaenger_id, von_id, termin_id, protokoll_id, schluessel) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(art, empfaengerId, vonId ?? null, terminId ?? null, protokollId ?? null, schluessel ?? null).lastInsertRowid;

// Erinnerungen der Leitung, deren Anlass noch besteht (Termin offen bzw. Prüffall ungeklärt)
export const getErinnerungenLeitung = (objektIds = null) =>
  db
    .prepare(
      `SELECT e.id, e.termin_id, e.protokoll_id, e.gesendet_am, e.empfaenger_id, v.name AS von_name,
              COALESCE(p.objekt_id, pr.objekt_id) AS objekt_id, o.name AS objekt_name,
              t.faellig_am, p.art AS leistung_art, a.bezeichnung AS anlage, a.slug AS anlage_slug, pr.nummer, pr.dateiname
       FROM erinnerungen e
       LEFT JOIN benutzer v ON v.id = e.von_id
       LEFT JOIN termine t ON t.id = e.termin_id
       LEFT JOIN positionen p ON p.id = t.position_id
       LEFT JOIN anlagen a ON a.id = p.anlage_id
       LEFT JOIN protokolle pr ON pr.id = e.protokoll_id
       JOIN objekte o ON o.id = COALESCE(p.objekt_id, pr.objekt_id)
       WHERE e.art = 'leitung' AND (t.status = 'offen' OR pr.zuordnung = 'pruefen') AND ${nurObjekte("o.id", objektIds)}
       ORDER BY e.id DESC`,
    )
    .all(...idParameter(objektIds));

export const hatErinnerung = ({ art, empfaengerId, terminId = null, protokollId = null, schluessel = null }) =>
  db
    .prepare(
      `SELECT COUNT(*) AS n FROM erinnerungen
       WHERE art = ? AND empfaenger_id = ? AND termin_id IS ? AND protokoll_id IS ? AND schluessel IS ?`,
    )
    .get(art, empfaengerId, terminId, protokollId, schluessel).n > 0;

export default db;
