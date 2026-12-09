# PROOFM – Prototyp

Compliance- und Nachweisplattform für das technische Facility Management
(Portfolioarbeit „Produktmanagement & agile Produktentwicklung“, DHBW Mannheim).

> **Vom Leistungsverzeichnis zum lückenlosen Nachweis – ohne CAFM-Projekt.**

Der Prototyp setzt die Roadmap-Stufe **„Now“** aus dem Strategiedokument um:

| Baustein | Umsetzung im Prototyp |
|---|---|
| 1 · LV-Ingestion | LV als **XLSX, CSV oder PDF** hochladen → Positionen (Pos., Anlage, Leistung, Norm, Zyklus, Preis, intern/extern) werden extrahiert → Vorschau prüfen/korrigieren → übernehmen |
| 2 · Wartungsplan & Disposition | Positionen mit gleichem Anlagennamen werden zu einer **Anlage** gebündelt (z. B. Aufzug: Wartung + Hauptprüfung); Termine für 24 Monate aus dem Zyklus, SV-Prüfungen rollierend ab dem tatsächlichen Prüfdatum; je Position intern (Kostenstelle) oder extern (Nachunternehmer) |
| 3 · Nachweis-Engine | Protokolle per Upload (intern) oder **Nachunternehmer-Portal ohne Login** → Text lesen → automatisch der richtigen Wartungsposition zuordnen → Status „nachgewiesen“. Mängel werden als Folgeaufgaben extrahiert. Unsichere Fälle landen in der **Prüf-Warteschlange** (Human-in-the-Loop) |
| 4 · Eskalation & Ampel | Ampel je Termin (grün = nachgewiesen, gelb = **jetzt beauftragen**: Vorwarnzeit läuft, noch nicht vergeben, rot = überfällig), Vorwarnzeit standardmäßig 9 Monate, Nachweisquote je Objekt, Eskalationsliste, Vorschau der nächsten 3/6/9/12 Monate, **Northstar**: automatisch zugeordnete Nachweise pro Woche |

Bewusst **nicht** enthalten: Beschaffungsstrecke, Auftraggeber-Lesezugang, ERP-/CAFM-Schnittstellen, Mail-Inbox (IMAP).

---

## Quickstart (Docker Desktop + Windows)

1: Im Projektordner die .env-Datei aus dem Beispiel erstellen
```bash
copy .env.example .env      # macOS/Linux: cp .env.example .env
```

2: Danach muss der Seed in der .env mit einem richtigen ersetzt werden, dafür im Terminal diesen befehl eingeben um einen zufälligen zu erstellen
```bash
[guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()
```

3: Docker Desktop starten. Eigentlich installiert Docker die relevanten Images beim ersten Start des Programms selbst (wenn eine Intenetverbindung existiert), aber zur Sicherheit wären hier vorab die Images, die es braucht.:
```
'docker pull node:24-alpine' (Backend (backend/Dockerfile) und Frontend-Build (frontend/Dockerfile, Stage builder))
'docker pull nginx:alpine' (Liefert das gebaute Frontend aus (frontend/Dockerfile))
```

4: (Erstmal Docker Desktop starten sodass die relevanten Images laufen) Bauen + Starten des Programms
```
docker compose up -d --build
```

PROOFM ist als Website gebaut (noch lokal). Mit diesen Testanmeldedaten meldet man sich als unsere Hauptpersona Martin Schneider an. Er betreut mehrere Gebäude mit hunderten Wartungspflichten (Im PoC 2). Die Pflichten stehen im Leistungsverzeichnis (LV), die Nachweise kommen als PDF per Mail (das eben noch nicht). Die Verbindung zwischen beiden stellt er heute von Hand her, mit Excel, Outlook und Fileshare. Fehlt im entscheidenden Moment ein Nachweis, wird eine Vertragsstrafe fällig, auch wenn die Wartung tatsächlich erledigt wurde.

PROOFM schließt genau diese Lücke: Soll (LV) und Ist (Protokoll) werden automatisch verbunden.
→ **http://localhost:8080** · Login: `objektleiter@proofm.de` / `proofm2026` (aus der `.env`)

Beim ersten Start werden automatisch zwei Demo-Objekte mit Historie angelegt. Im Bürohaus sind einige Wartungen
bewusst **überfällig**, damit Ampel und Eskalation etwas zeigen.

Zurücksetzen (Datenbank + Uploads löschen): `docker compose down -v`

> **Update auf v2 (Schema v2):** Eine Datenbank aus v1 wird beim Start mit einer Meldung abgelehnt, weil es keine
> Migrationen gibt. Einmal zurücksetzen (`docker compose down -v`, lokal den Ordner `backend/data` löschen), danach
> legt der Start Demo-Benutzer und Demo-Daten neu an.

## Demo-Ablauf (ca. 5 Minuten)

Die Beispieldateien liegen in `BeispielProtokolle/`. Neu erzeugen mit `npm run samples`. Die Protokolldaten passen sich dabei
dem heutigen Datum an.

1. **Übersicht**: Compliance-Score, überfällige Termine, Eskalationsliste, Northstar-Chart.
2. **Protokoll-Eingang** → Objekt „Bürohaus Mainzer Landstraße“ → alle vier `BeispielProtokolle/protokoll-*` hochladen:
   - `protokoll-aufzug.pdf` → **automatisch** Pos. 1.1 zugeordnet, die Ampel springt auf grün (*Aha-Moment*)
   - `protokoll-bma-maengel.pdf` → automatisch Pos. 2.1 zugeordnet **und 2 Mängel** als Folgeaufgaben angelegt
   - `protokoll-rlt-mehrdeutig.txt` → passt auf RLT Nord **und** Süd → **Prüf-Warteschlange** mit Begründung je Vorschlag, per Klick bestätigen
   - `protokoll-rlt-equipment.txt` → nennt die Equipment-Nr. der RLT Nord → **automatisch** zugeordnet, ohne Positionsnummer
   - `protokoll-unbekannt.txt` → keine passende Pflicht → Prüf-Warteschlange ohne Vorschlag
3. **Objekt anlegen** → `samples/lv-beispiel.xlsx` (oder `.csv`/`.pdf`) einlesen → Vorschau → übernehmen → Anlagen und Termine (die nächsten 24 Monate) werden automatisch erstellt.
4. Im Objekt: **Positionen & Disposition** intern/extern umstellen, Nachunternehmer zuweisen.
5. **Nachunternehmer-Portal**: im Objekt „Öffnen ↗“ → ein Protokoll ohne Login hochladen (z. B. im Inkognito-Fenster). Geplant ist auch eine Schnittstelle, sodass man die Protokolle hier automatisch hochladen kann.


---

## Wie die Zuordnung funktioniert

Je offenem Termin des Objekts wird ein Score von 0 bis 1 berechnet (`backend/controller/lib/matcher.js`):

| Merkmal | Gewicht |
|---|---|
| Equipment-Nr. der Anlage im Protokoll („AZ-0417“, auch „AZ 0417“) | +0,60 |
| Positionsnummer im Protokoll („Pos. 2.1“, „LV-Pos. 1.1“) | +0,55 |
| Anlagen-Begriffsgruppe (Synonyme in `fachbegriffe.js`) | bis +0,30 |
| Ortszusatz passt / widerspricht (Nord/Süd, Haus A …) | +0,10 / −0,15 |
| Art passt / widerspricht (Wartung oder SV-Prüfung, `ART_SIGNALE` in `fachbegriffe.js`) | +0,10 / −0,30 |
| Norm im Protokoll | +0,10 |
| Durchführungsdatum nahe an der Frist | bis +0,15 |

**Automatisch** zugeordnet wird ab einem Score von **0,8** und mindestens 0,15 Abstand zur nächstbesten Position.
Alles andere geht in die Prüf-Warteschlange; jeder Vorschlag bringt seine Gründe mit (z. B. „Equipment-Nr. RLT-N-01
steht im Bericht (+0,6)“). Das entspricht der „Konfidenzschwelle als Produktfeature“ aus der Risikoanalyse (Feasibility).

**Nachweisquote** = nachgewiesene Termine ÷ (bis heute fällige + bereits nachgewiesene Termine).

**Vorwarnzeit:** zuerst die der Anlage bzw. Leistung, sonst die persönliche Einstellung, sonst 9 Monate. Bei kürzerem
Turnus beginnt die Warnung mit der letzten planmäßigen Durchführung. Vergebene Leistungen werden nie gelb.

Tests (ohne Datenbank, ohne KI-Schlüssel): `npm test`

---

## Architektur

```
Browser ──► nginx (Container "frontend", Port 8080)
              ├─ /        → React-Build (SPA)
              └─ /api/*   → proxy_pass http://backend:3000
backend (Express, nur im internen Docker-Netz)
  └─ Volume proofm-data:/app/data → proofm.db (SQLite) + uploads/
```

```
Integration Prototyp/
├── docker-compose.yml   .env.example   package.json (npm workspaces)
├── BeispielProtokolle/          Beispiel-LVs und -Protokolle
├── backend/
│   ├── controller/
│   │   ├── app.js               Einstieg, Router, Seed beim ersten Start
│   │   ├── routes/              auth, dashboard, objekte, lv, positionen, protokolle, nachunternehmer, portal
│   │   ├── middleware/          session, authMiddleware (requireAuth)
│   │   └── lib/                 lvParser, matcher, fachbegriffe, plan (Ampel/Vorschau/Quote), slug, claude, textExtract, upload
│   ├── model/                   schema.sql, database.js (Queries), *Model.js (Geschäftslogik)
│   ├── scripts/                 seed.js, demo-daten.js, make-samples.js
│   └── test/                    node --test: Fristenlogik, Matcher, Anlagen-Gruppierung
└── frontend/
    ├── nginx.conf   Dockerfile
    └── src/  App.jsx  api.js  components/  pages/
```

### Umgebungsvariablen

| Variable | Pflicht | Beschreibung |
|---|---|---|
| `APP_PORT` | ✓ | Port des Backends (Container: 3000) |
| `SESSION_SECRET` | ✓ | Geheimnis für Session-Cookies |
| `DB_PATH` | ✓ | SQLite-Datei (Container: `/app/data/proofm.db`) |
| `UPLOAD_DIR` | ✓ | Ablage für LVs/Protokolle (Container: `/app/data/uploads`) |
| `DEMO_EMAIL` / `DEMO_PASSWORT` | ✓ | Demo-Zugang, wird beim ersten Start angelegt |

### API (Auszug)

| Methode | Route | Zweck |
|---|---|---|
| POST | `/api/login` · `/api/logout` | Session |
| GET | `/api/dashboard` | Objekte + Score, Eskalationen, Northstar |
| GET/POST | `/api/objekte` · `/api/objekte/:id` | Objekte, Detail mit Anlagen, Positionen + Terminen |
| GET | `/api/vorschau?monate=6&objektId=1` | Anstehende Wartungen und SV-Prüfungen je Monat (3, 6, 9, 12 Monate) |
| POST | `/api/objekte/:id/lv` | LV hochladen → Vorschlag |
| POST | `/api/objekte/:id/lv/:lvId/uebernehmen` | Positionen speichern + Termine erzeugen |
| PATCH | `/api/positionen/:id` | Disposition intern/extern |
| POST | `/api/objekte/:id/protokolle` | Protokolle hochladen → Zuordnung |
| GET | `/api/protokolle?zuordnung=pruefen` | Prüf-Warteschlange |
| POST | `/api/protokolle/:id/bestaetigen` · `/aufheben` | Human-in-the-Loop |
| GET/PATCH | `/api/maengel` | Folgeaufgaben |
| GET/POST | `/api/portal/:token` · `/api/portal/:token/upload` | Nachunternehmer-Portal (ohne Login) |

## Bekannte Grenzen des Prototyps

- Ein Benutzer; die Rollen und Ebenen (Niederlassung › Bereich › Objekt) stehen im Datenmodell, Zugriffsregeln und Cockpits folgen. Sessions liegen im Arbeitsspeicher (nach einem Neustart neu einloggen).
- Termine reichen 24 Monate ab Planstart; liegt die nächste Frist dahinter (z. B. SV-Prüfung alle 36 Monate), wird sie trotzdem angelegt.
- Die persönliche Vorwarnzeit wird schon berücksichtigt, ist aber noch nicht in der Oberfläche einstellbar.
- Kein HTTPS. Für den Betrieb hinter einem Reverse-Proxy `cookie.secure` in `middleware/session.js` aktivieren.

