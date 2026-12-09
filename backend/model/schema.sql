-- PROOFM – Datenmodell (Schema v2)
-- Datumswerte werden als ISO-Text gespeichert (YYYY-MM-DD bzw. YYYY-MM-DDTHH:MM:SS)
--
-- Hierarchie: Einheit (Unternehmen › Niederlassung › Bereich) › Objekt › Anlage › Position (Pflicht) › Termin
-- Es gibt keine Migrationen: Änderungen an bestehenden Tabellen brauchen einen DB-Reset.
-- database.js bricht beim Start ab, wenn eine Datenbank mit älterer user_version gefunden wird.

PRAGMA foreign_keys = ON;

-- Organisationsebenen über dem Objekt (für Drill-down, Rollen und Cockpits)
CREATE TABLE IF NOT EXISTS einheiten (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id           INTEGER REFERENCES einheiten(id) ON DELETE CASCADE,
    typ                 TEXT NOT NULL CHECK (typ IN ('unternehmen', 'niederlassung', 'bereich')),
    name                TEXT NOT NULL,
    slug                TEXT NOT NULL,           -- Teil der Adresse, z. B. rhein-main
    ziel_quote          INTEGER,                 -- Ziel-Nachweisquote in %, ohne Wert gilt die übergeordnete Einheit
    freigabe_grenze_eur REAL                     -- ohne Wert gilt die übergeordnete Einheit
);

CREATE TABLE IF NOT EXISTS benutzer (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    passwort_hash TEXT NOT NULL,
    name          TEXT NOT NULL,
    rolle         TEXT NOT NULL DEFAULT 'objektleitung'
                  CHECK (rolle IN ('niederlassungsleitung', 'bereichsleitung', 'objektleitung', 'admin')),
    einheit_id    INTEGER REFERENCES einheiten(id) ON DELETE SET NULL,  -- Niederlassungs- bzw. Bereichsleitung
    objekt_id     INTEGER REFERENCES objekte(id) ON DELETE SET NULL     -- Objektleitung (optional)
);

-- Persönliche Einstellungen; fehlt die Zeile, gelten die Standardwerte
CREATE TABLE IF NOT EXISTS benutzer_einstellungen (
    benutzer_id               INTEGER PRIMARY KEY REFERENCES benutzer(id) ON DELETE CASCADE,
    vorwarnung_monate         INTEGER NOT NULL DEFAULT 9,
    vorwarnung_wartung_monate INTEGER,           -- optional abweichend für Wartungen
    benachrichtigungen        TEXT,              -- JSON
    startseite                TEXT               -- Adresse, z. B. /meine-objekte/uebersicht
);

CREATE TABLE IF NOT EXISTS objekte (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    einheit_id    INTEGER REFERENCES einheiten(id) ON DELETE SET NULL,  -- Bereich
    name          TEXT NOT NULL,
    slug          TEXT NOT NULL,
    adresse       TEXT,
    auftraggeber  TEXT,
    plan_start    TEXT NOT NULL,                 -- Beginn des Planungshorizonts
    portal_token  TEXT NOT NULL UNIQUE,          -- Upload-Link für Nachunternehmer (ohne Login)
    erstellt_am   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS nachunternehmer (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    firma           TEXT NOT NULL,
    ansprechpartner TEXT,
    email           TEXT,
    telefon         TEXT,
    konditionen     TEXT
);

CREATE TABLE IF NOT EXISTS lv_dokumente (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    objekt_id    INTEGER NOT NULL REFERENCES objekte(id) ON DELETE CASCADE,
    dateiname    TEXT NOT NULL,
    pfad         TEXT NOT NULL,
    methode      TEXT NOT NULL CHECK (methode IN ('regel', 'claude')),
    importiert_am TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Anlage = die Einheit, über die Objektleitungen sprechen; bündelt Wartung und SV-Prüfung
CREATE TABLE IF NOT EXISTS anlagen (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    objekt_id        INTEGER NOT NULL REFERENCES objekte(id) ON DELETE CASCADE,
    bezeichnung      TEXT NOT NULL,
    slug             TEXT NOT NULL,
    gewerk           TEXT,
    standort         TEXT,
    equipment_nr     TEXT,
    hersteller       TEXT,
    baujahr          INTEGER,
    pruforganisation TEXT,
    ansprechpartner  TEXT,
    stichworte       TEXT                        -- kommagetrennt, Begriffsgruppen + Ortszusätze
);

-- Position = eine Pflicht (Leistung) an einer Anlage, z. B. Wartung halbjährlich oder SV-Prüfung alle 24 Monate
CREATE TABLE IF NOT EXISTS positionen (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    objekt_id               INTEGER NOT NULL REFERENCES objekte(id) ON DELETE CASCADE,
    anlage_id               INTEGER NOT NULL REFERENCES anlagen(id) ON DELETE CASCADE,
    lv_dokument_id          INTEGER REFERENCES lv_dokumente(id) ON DELETE SET NULL,
    pos_nr                  TEXT,
    art                     TEXT NOT NULL DEFAULT 'wartung' CHECK (art IN ('wartung', 'sv_pruefung', 'sonstiges')),
    gewerk                  TEXT,
    leistung                TEXT,
    norm                    TEXT,
    zyklus_monate           INTEGER NOT NULL DEFAULT 12,
    vorwarnung_tage         INTEGER,             -- abweichende Vorwarnzeit dieser Anlage/Leistung
    letzte_durchfuehrung_am TEXT,                -- Basis für den rollierenden Folgetermin
    preis                   REAL,
    verantwortung           TEXT NOT NULL DEFAULT 'intern' CHECK (verantwortung IN ('intern', 'extern')),
    kostenstelle            TEXT,
    nachunternehmer_id      INTEGER REFERENCES nachunternehmer(id) ON DELETE SET NULL,
    stichworte              TEXT                 -- kommagetrennt, für das Protokoll-Matching
);

-- Termine: ein Eintrag je fälliger Durchführung (Horizont 24 Monate, mindestens der nächste Termin)
CREATE TABLE IF NOT EXISTS termine (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    position_id     INTEGER NOT NULL REFERENCES positionen(id) ON DELETE CASCADE,
    faellig_am      TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'nachgewiesen')),
    protokoll_id    INTEGER REFERENCES protokolle(id) ON DELETE SET NULL,
    nachgewiesen_am TEXT
);

CREATE TABLE IF NOT EXISTS protokolle (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    objekt_id        INTEGER NOT NULL REFERENCES objekte(id) ON DELETE CASCADE,
    nummer           TEXT UNIQUE,                -- lesbare Kennung, z. B. PR-2026-0187
    dateiname        TEXT NOT NULL,
    pfad             TEXT NOT NULL,
    mimetype         TEXT,
    text             TEXT,
    quelle           TEXT NOT NULL DEFAULT 'intern' CHECK (quelle IN ('intern', 'portal')),
    absender         TEXT,                       -- Freitext beim Portal-Upload
    eingegangen_am   TEXT NOT NULL DEFAULT (datetime('now')),
    durchfuehrung_am TEXT,
    termin_id        INTEGER REFERENCES termine(id) ON DELETE SET NULL,
    konfidenz        REAL,
    zuordnung        TEXT NOT NULL DEFAULT 'offen' CHECK (zuordnung IN ('auto', 'pruefen', 'manuell', 'offen')),
    vorschlaege      TEXT,                       -- JSON: Top-3-Kandidaten mit Begründung für die Prüffälle
    methode          TEXT,                       -- 'regel' oder 'claude'
    pflichtangaben   TEXT,                       -- JSON: Prüfer, Datum, Unterschrift, Messgerät (Portal v2)
    eingangsnummer   TEXT                        -- Bestätigung für den Betrieb (Portal v2)
);

-- Der Mängel-Workflow mit 7 Stufen folgt in Phase 3 (AP10) und ändert die Status-Prüfung (neuer Reset).
CREATE TABLE IF NOT EXISTS maengel (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    nummer         TEXT UNIQUE,                  -- lesbare Kennung, z. B. M-2026-0141
    protokoll_id   INTEGER NOT NULL REFERENCES protokolle(id) ON DELETE CASCADE,
    position_id    INTEGER REFERENCES positionen(id) ON DELETE SET NULL,
    anlage_id      INTEGER REFERENCES anlagen(id) ON DELETE SET NULL,
    beschreibung   TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'erledigt')),
    verantwortlich TEXT,
    frist          TEXT,
    kategorie      TEXT,
    erstellt_am    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_einheiten_slug ON einheiten(parent_id, slug);
CREATE INDEX IF NOT EXISTS idx_objekte_einheit ON objekte(einheit_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_anlagen_slug ON anlagen(objekt_id, slug);
CREATE INDEX IF NOT EXISTS idx_positionen_objekt ON positionen(objekt_id);
CREATE INDEX IF NOT EXISTS idx_positionen_anlage ON positionen(anlage_id);
CREATE INDEX IF NOT EXISTS idx_termine_position ON termine(position_id);
CREATE INDEX IF NOT EXISTS idx_protokolle_objekt ON protokolle(objekt_id);

PRAGMA user_version = 2;
