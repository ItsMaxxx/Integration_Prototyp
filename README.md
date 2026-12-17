# PROOFM – Prototyp

Compliance- und Nachweisplattform für das technische Facility Management
(Portfolioarbeit „Produktmanagement & agile Produktentwicklung“, DHBW Mannheim).

> **Vom Leistungsverzeichnis zum lückenlosen Nachweis – ohne CAFM-Projekt.**

Der Prototyp setzt die Roadmap-Stufe **„Now“** aus dem Strategiedokument um:

| Baustein | Umsetzung im Prototyp |
|---|---|
| 1 · LV-Ingestion | LV als **XLSX, CSV oder PDF** hochladen → Positionen (Pos., Anlage, Leistung, Norm, Zyklus, Preis, intern/extern) werden extrahiert → Vorschau prüfen/korrigieren → übernehmen |
| 2 · Wartungsplan & Vergabe | Positionen mit gleichem Anlagennamen werden zu einer **Anlage** gebündelt (z. B. Aufzug: Wartung + Hauptprüfung); Termine für 24 Monate aus dem Zyklus, SV-Prüfungen rollierend ab dem tatsächlichen Prüfdatum; je Position intern (Kostenstelle) oder extern (Nachunternehmer) |
| 3 · Nachweis-Engine | Protokolle per Upload (intern) oder **Nachunternehmer-Portal mit Zugangscode je Firma** → Text lesen → automatisch der richtigen Wartungsposition zuordnen → Status „nachgewiesen“. Mängel werden als Folgeaufgaben extrahiert. Unsichere Fälle werden **Prüffälle** mit Begründung (Human-in-the-Loop). Mängel laufen in sieben Stufen bis zur Nachprüfung, Angebote über der Freigabegrenze gibt die Bereichsleitung frei |
| 4 · Eskalation & Ampel | Ampel je Termin (grün = nachgewiesen, blau = beauftragt, gelb = **jetzt beauftragen**: Vorwarnzeit läuft, noch nicht vergeben, grau = in Zukunft, rot = überfällig), Vorwarnzeit standardmäßig 9 Monate, Nachweisquote je Objekt, Eskalationsliste, Vorschau der nächsten 3/6/9/12 Monate, **Northstar**: automatisch zugeordnete Nachweise pro Woche |
| 5 · Rollen & Berichte (v2) | **Drei Subdomains mit eigener Anmeldung** für Objekt-, Bereichs- und Niederlassungsleitung, Zugriffsschutz je Ebene; Kennzahlen und Grafiken je Ebene, Entscheidungen und Ziele der Leitung; Rückblick (Monat, Quartal, Jahr), Ausblick und Anlagenblatt als Druckansicht; E-Mail-Erinnerungen (optional per SMTP) |

Bewusst **nicht** enthalten: Beschaffungsstrecke, Auftraggeber-Lesezugang, ERP-/CAFM-Schnittstellen, Mail-Inbox (IMAP).

Hauptpersona ist Martin Schneider: Objektleiter, betreut genau ein großes Objekt (insgesamt gibt es 64 Objekte in
10 Bereichen, jedes mit eigener Objektleitung). Die Pflichten stehen im Leistungsverzeichnis (LV), die Nachweise kommen
als PDF per Mail. Die Verbindung zwischen beiden stellt er heute von Hand her, mit Excel, Outlook und Fileshare. Fehlt im
entscheidenden Moment ein Nachweis, wird eine Vertragsstrafe fällig, auch wenn die Wartung tatsächlich erledigt wurde.
PROOFM schließt diese Lücke: Soll (LV) und Ist (Protokoll) werden automatisch verbunden.

---

## Quickstart auf einem neuen Rechner

Gebraucht werden nur **Git** und **Docker Desktop** (Windows, macOS) bzw. Docker mit Compose (Linux). Node.js ist nur für
die Entwicklung ohne Docker nötig.

**1. Code holen** (der aktuelle Stand liegt auf `main`):
```bash
git clone https://github.com/ItsMaxxx/Integration_Prototyp.git
cd Integration_Prototyp
```

**2. `.env` anlegen** aus dem Beispiel:
```bash
copy .env.example .env      # PowerShell: Copy-Item .env.example .env   ·   macOS/Linux: cp .env.example .env
```
In der `.env` den Wert von `SESSION_SECRET` durch einen zufälligen ersetzen. Einen erzeugen:
```powershell
[guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()     # PowerShell
```
```bash
openssl rand -hex 32                                            # macOS/Linux
```
Mit dem Platzhalter oder einem Wert unter 32 Zeichen startet das Backend nicht, weil sich damit Sitzungs-Cookies fälschen ließen.

**3. Docker Desktop starten, dann bauen und starten:**
```bash
docker compose up -d --build
```
Der erste Build lädt `node:24-alpine` und `nginx:alpine` aus dem Internet und dauert ein paar Minuten. Danach legt der
Start Datenbank, Demo-Konten und Demo-Daten an.

**4. Öffnen:** http://localhost:8080 zeigt den Wegweiser zu den drei Anmeldungen (siehe [Logins](#logins)).


**Später aktualisieren** (wer schon eine ältere Version laufen hatte):
```bash
git pull
docker compose down -v
docker compose up -d --build
```
`down -v` löscht die alte Datenbank, damit die aktuellen Demo-Daten angelegt werden (eigene Uploads gehen dabei verloren).
Ohne Zurücksetzen lehnt das Backend eine Datenbank mit älterem Schema beim Start mit einer Meldung ab, weil es keine
Migrationen gibt.

### Wenn etwas nicht geht

| Problem | Lösung |
|---|---|
| Port 8080 ist belegt | In `docker-compose.yml` bei `frontend` `"8080:80"` z. B. in `"8090:80"` ändern, dann alle Adressen mit `:8090` aufrufen. |
| `objekt.localhost` lädt nicht | Chrome, Edge oder Firefox nutzen; Safari löst `*.localhost` je nach System nicht auf. Sonst in die hosts-Datei eintragen: `127.0.0.1 objekt.localhost bereich.localhost niederlassung.localhost` |
| Seite sieht veraltet aus | Einmal **Strg + F5** (macOS: Cmd + Shift + R). |
| Anmeldung schlägt fehl | Jedes Konto gilt nur auf seiner Subdomain. Wurden E-Mail oder Passwort in der `.env` geändert: `docker compose down -v` und neu starten. |
| Backend startet nicht | `docker logs proofm-backend` zeigt, was fehlt (z. B. eine leere Pflichtvariable in der `.env`). |
| Nach Neustart abgemeldet | Gewollt: Sitzungen liegen im Arbeitsspeicher. Neu anmelden. |

### Ohne Docker (Entwicklung)

Node.js **24** (das Backend nutzt das eingebaute `node:sqlite`):
```bash
npm install
npm run dev        # Backend auf :3000, Frontend auf :5173
npm test
```
Dann http://objekt.localhost:5173 usw. Die Datenbank liegt in `backend/data/`; zum Zurücksetzen den Ordner löschen.

### Logins

Jede Ebene hat eine eigene Subdomain und ein eigenes Konto, das nur dort gilt:

| Ebene | Adresse | E-Mail | Passwort | Person | Sieht |
|---|---|---|---|---|---|
| Objektleitung | **http://objekt.localhost:8080** | `objektleiter@proofm.de` | `proofm2026` | Martin Schneider | Bürohaus Mainzer Landstraße |
| Bereichsleitung | **http://bereich.localhost:8080** | `bereichsleiter@proofm.de` | `proofm2026` | Claudia Berger | Bereich Frankfurt (6 Objekte) |
| Niederlassungsleitung | **http://niederlassung.localhost:8080** | `niederlassungsleiter@proofm.de` | `proofm2026` | Thomas Reuter | Niederlassung Rhein-Main (10 Bereiche, 64 Objekte) |

Was die Ebenen sehen und tun:

| Ebene | Sieht | Tut |
|---|---|---|
| Objektleitung | ihr eines Objekt im Detail: Termine, Nachweise, Mängel, Anlagen | Berichte hochladen und zuordnen, LV einlesen, Leistungen vergeben, Mängel bearbeiten |
| Bereichsleitung | Summen je Objekt, einzeln nur Ausnahmen; Filter nach Objekt | Objekte anlegen und Objektleitungen zuweisen, Angebote freigeben, an Fälle erinnern |
| Niederlassungsleitung | Summen je Bereich; Filter nach Bereich und Objekt | Ziele und Grenzen setzen, sonst nur lesen |

Externe Firmen brauchen kein Konto, aber einen Zugangscode: Link und Codes stehen unter Nachweise › Upload-Seite für Betriebe.
Die Werte kommen beim ersten Start aus der `.env` (`DEMO_EMAIL`, `DEMO_EMAIL_BEREICH`, `DEMO_EMAIL_NIEDERLASSUNG`, `DEMO_PASSWORT`).
Wer sie dort ändert, muss die Datenbank danach zurücksetzen.

`*.localhost` funktioniert in Chrome, Edge und Firefox ohne weitere Einrichtung. `http://localhost:8080` zeigt nur den Wegweiser zu
den drei Anmeldungen. Auf einem Server braucht es DNS-Einträge für die drei Subdomains, eine reine IP-Adresse reicht nicht
(siehe [Online hosten](#online-hosten-render)).

Beim ersten Start werden automatisch 64 erfundene Demo-Objekte in 10 Bereichen der Niederlassung Rhein-Main angelegt, mit
Historie, Mängeln, Prüffällen und je einer (erfundenen) Objekt- und Bereichsleitung. Als Objektleitung sieht Martin Schneider nur das Bürohaus Mainzer Landstraße. Einige Termine sind bewusst **überfällig**, damit Ampel und Eskalation etwas zeigen.
Alle Daten sind relativ zum Tag des ersten Starts.

Zurücksetzen (Datenbank + Uploads löschen): `docker compose down -v`, ohne Docker den Ordner `backend/data` löschen.

## Demo-Ablauf (ca. 5 Minuten)

Die Kurzfassung für eine Vorführung.

Die Beispieldateien liegen in `BeispielProtokolle/`. Mit `npm run samples` (Node 24) entstehen frische Dateien
mit heutigem Datum in `samples/`; für die Demo reichen die mitgelieferten.

Start als Objektleitung auf http://objekt.localhost:8080.

1. **Übersicht**: Nachweisquote, überfällige Termine, Termine der nächsten 12 Monate, Northstar-Chart.
2. **Nachweise › Eingang** → alle `BeispielProtokolle/protokoll-*` hochladen:
   - `protokoll-aufzug.pdf` → **automatisch** Pos. 1.1 zugeordnet, die Ampel springt auf grün (*Aha-Moment*)
   - `protokoll-bma-maengel.pdf` → automatisch Pos. 2.1 zugeordnet **und 2 Mängel** als Folgeaufgaben angelegt
   - `protokoll-rlt-mehrdeutig.txt` → passt auf RLT Nord **und** Süd → **Prüffall** mit Begründung je Vorschlag, per Klick bestätigen
   - `protokoll-rlt-equipment.txt` → nennt die Equipment-Nr. der RLT Nord → **automatisch** zugeordnet, ohne Positionsnummer
   - `protokoll-unbekannt.txt` → keine passende Pflicht → Prüffall ohne Vorschlag
3. **Anlagen › LV einlesen** → `BeispielProtokolle/lv-beispiel.xlsx` (oder `.csv`/`.pdf`) einlesen → Vorschau → übernehmen → Anlagen und Termine (die nächsten 24 Monate) werden automatisch erstellt.
4. **Anlagen › Leistungen und Vergabe**: intern/extern umstellen, Nachunternehmer zuweisen.
5. **Mängel**: einen der beiden BMA-Mängel durch die Stufen führen. Mit einer Angebotssumme über 5.000 € wartet er auf die Freigabe der Bereichsleitung.
6. **bereich.localhost:8080**: Übersicht, **Objekte** im Vergleich (auch anlegen und einer Objektleitung zuweisen), unter **Entscheidungen** das Angebot freigeben oder die Objektleitung erinnern. Termine, Mängel und Berichte zeigen Summen je Objekt. Hochladen und bearbeiten kann nur die Objektleitung. **niederlassung.localhost:8080**: Summen je Bereich (Übersicht, **Bereiche** im Vergleich, Termine, Mängel, Berichte). Oben auf jeder Seite einen Bereich wählen: Dann gelten alle Zahlen für ihn, aufgeteilt nach seinen Objekten, und die Wahl bleibt beim Wechsel des Reiters. Die Niederlassung sieht nur zu und setzt Ziele; freigeben, erinnern und Objekte zuweisen macht die Bereichsleitung.
7. **Berichte › Rückblick** für Monat, Quartal oder Jahr und **Ausblick**, z. B. auf das nächste Quartal → „Als PDF speichern“.
8. **Upload-Seite für Betriebe** (Nachweise) → für eine Firma einen Zugangscode erzeugen, damit ein Protokoll hochladen (z. B. im Inkognito-Fenster): Eingangsnummer und Check der Pflichtangaben. Geplant ist auch eine Schnittstelle, sodass man die Protokolle hier automatisch hochladen kann.


---

## Online hosten (Render)

Das `Dockerfile` im Projekt-Root ist eine Ein-Container-Variante: Das Backend liefert die gebaute Oberfläche selbst aus,
nginx entfällt. GitHub Pages reicht nicht, weil es nur statische Dateien ausliefert; PROOFM braucht das Node-Backend.

**1. Dienst anlegen:** Render → **New Web Service** → dieses Repo, Branch `main` → Language **Docker** → Instance Type
**Free**. Umgebungsvariablen:

| Variable | Wert |
|---|---|
| `SESSION_SECRET` | mindestens 32 zufällige Zeichen (siehe Quickstart) |
| `DEMO_EMAIL` / `DEMO_EMAIL_BEREICH` / `DEMO_EMAIL_NIEDERLASSUNG` | Demo-Konten, z. B. wie in `.env.example` |
| `DEMO_PASSWORT` | ein eigenes, langes Passwort, **nicht** den Wert aus `.env.example` (der steht öffentlich im Repo) |
| `BASIS_URL` | `https://<eigene-domain>` (für Links in E-Mails) |
| `ANTHROPIC_API_KEY` | optional, nur mit Ausgabenlimit: Die Upload-Seite ist ohne Login erreichbar |

Den Port gibt Render über `PORT` vor, `TRUST_PROXY=1` setzt das Dockerfile (Render steht als HTTPS-Proxy davor, das
Sitzungs-Cookie gilt dann nur verschlüsselt). Jeder Push auf `main` baut den Dienst neu.

**2. Eigene Domain mit drei Subdomains:** Die Rolle hängt an der Subdomain. Unter der Render-Adresse `…onrender.com`
erscheint deshalb nur der Wegweiser, anmelden kann man sich dort nicht. Gebraucht wird eine eigene Domain, z. B. bei
STRATO, und darunter:

| Subdomain | DNS-Eintrag beim Domain-Anbieter |
|---|---|
| `objekt.<domain>` | CNAME auf `<dienst>.onrender.com` |
| `bereich.<domain>` | CNAME auf `<dienst>.onrender.com` |
| `niederlassung.<domain>` | CNAME auf `<dienst>.onrender.com` |

In Render unter **Settings › Custom Domains** alle drei eintragen und jeweils **Verify** klicken. Render stellt die
HTTPS-Zertifikate selbst aus, sobald der DNS-Eintrag sichtbar ist (bei STRATO meist nach einigen Minuten bis Stunden).
STRATO erlaubt keine Wildcard-Einträge (`*.<domain>`), deshalb drei einzelne. Der kostenlose Render-Tarif enthält zwei
eigene Domains, jede weitere kostet 0,25 $ im Monat. Ohne eigene Domain zeigt `…onrender.com` weiter nur den Wegweiser.

Im Free-Tarif schläft der Dienst nach ca. 15 Minuten ohne Besucher ein (erster Aufruf danach ~1 Minute), und die
Datenbank wird bei jedem Neustart frisch aus den Demo-Daten angelegt. Vor einem Interview die Seite also kurz vorher
einmal aufrufen.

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
Alles andere wird ein Prüffall; jeder Vorschlag bringt seine Gründe mit (z. B. „Equipment-Nr. RLT-N-01
steht im Bericht (+0,6)“). Das entspricht der „Konfidenzschwelle als Produktfeature“ aus der Risikoanalyse (Feasibility).

**Nachweisquote** = nachgewiesene Termine ÷ (bis heute fällige + bereits nachgewiesene Termine).

**Vorwarnzeit:** zuerst die der Anlage bzw. Leistung, sonst die persönliche Einstellung, sonst 9 Monate. Bei kürzerem
Turnus beginnt die Warnung mit der letzten planmäßigen Durchführung. Vergebene Leistungen werden nie gelb.

Tests (ohne KI-Schlüssel; Zugriff, Erinnerungen und Demo-Daten gegen eine eigene Datenbank im Temp-Ordner): `npm test`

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
│   │   ├── routes/              auth, adressen, cockpit, objekte, anlagen, lv, protokolle, maengel, berichte, portal, …
│   │   ├── middleware/          session, authMiddleware (requireAuth), zugriff (Sicht je Rolle)
│   │   └── lib/                 lvParser, matcher, fachbegriffe, plan (Ampel/Vorschau/Quote), kennzahlen (Cockpits), mangelStatus, pflichtangaben, mail, slug, claude, textExtract, upload
│   ├── model/                   schema.sql, database.js (Queries), *Model.js (Geschäftslogik)
│   ├── scripts/                 seed.js, demo-daten.js, make-samples.js
│   └── test/                    node --test: Fristen, Matcher, LV, Kennzahlen, Mängel, Zugriff, Pflichtangaben, Erinnerungen, Demo-Daten
└── frontend/
    ├── nginx.conf   Dockerfile
    └── src/
        ├── App.jsx  api.js  begriffe.js (Wortwahl der Oberfläche)
        ├── lib/adresse.js       Adressen, Reiter je Rolle, Umleitung alter Links
        ├── components/          Rahmen (Reiter, Navigation, Seitenleiste), Leitung (Filter nach Bereich und Objekt), …
        └── pages/               eine Datei je Reiter; *Leitung.jsx, Cockpit, Bereiche, Objekte, Objektblatt nur für die Leitung
```

### Umgebungsvariablen

| Variable | Pflicht | Beschreibung |
|---|---|---|
| `APP_PORT` | ✓ | Port des Backends (Container: 3000) |
| `SESSION_SECRET` | ✓ | Geheimnis für Session-Cookies, mindestens 32 zufällige Zeichen |
| `DB_PATH` | ✓ | SQLite-Datei (Container: `/app/data/proofm.db`) |
| `UPLOAD_DIR` | ✓ | Ablage für LVs/Protokolle (Container: `/app/data/uploads`) |
| `DEMO_EMAIL` / `DEMO_PASSWORT` | ✓ | Demo-Konto der Objektleitung, wird beim ersten Start angelegt |
| `DEMO_EMAIL_BEREICH` / `DEMO_EMAIL_NIEDERLASSUNG` | – | Demo-Konten der Leitung, gleiches Passwort (Standard: siehe Tabelle oben) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_VON` | – | E-Mail-Erinnerungen; ohne `SMTP_HOST` stehen sie nur im Log |
| `TRUST_PROXY` | – | Zahl der Proxys vor dem Backend (docker-compose: 1 für nginx, mit einem weiteren HTTPS-Proxy davor: 2). Lokal leer lassen |
| `BASIS_URL` | – | Öffentliche Adresse ohne Subdomain für Links in E-Mails (Standard `http://localhost:8080`) |

### API (Auszug)

| Methode | Route | Zweck |
|---|---|---|
| POST | `/api/login` · `/api/logout` | Session; die Subdomain legt die Rolle fest |
| GET | `/api/dashboard` | Objekte mit Nachweisquote, Eskalationen, Northstar |
| GET/POST | `/api/objekte` · `/api/objekte/:id` | Objekte, Detail mit Anlagen, Positionen + Terminen |
| GET | `/api/vorschau?monate=6&objektId=1` | Anstehende Wartungen und SV-Prüfungen je Monat (3, 6, 9, 12 Monate) |
| POST | `/api/objekte/:id/lv` | LV hochladen → Vorschlag |
| POST | `/api/objekte/:id/lv/:lvId/uebernehmen` | Positionen speichern + Termine erzeugen |
| PATCH | `/api/positionen/:id` | Vergabe intern/extern |
| POST | `/api/objekte/:id/protokolle` | Protokolle hochladen → Zuordnung |
| GET | `/api/protokolle?zuordnung=pruefen` | Prüffälle |
| POST | `/api/protokolle/:id/bestaetigen` · `/aufheben` | Human-in-the-Loop |
| GET/PATCH | `/api/maengel` · `/api/maengel/:id` | Mängel, Statuswechsel nur entlang der Kette |
| POST | `/api/maengel/:id/freigeben` | Angebot über der Freigabegrenze freigeben (nur Bereichsleitung) |
| GET | `/api/objektblatt/:id` | Ein Objekt in Kennzahlen (nur Leitung) |
| GET/POST | `/api/objektleitungen` · PUT `/api/objekte/:id/objektleitung` | Konto für eine Objektleitung anlegen, Objekt zuweisen (nur Bereichsleitung) |
| GET | `/api/cockpit?einheitId=2` · `/api/kennzahlen/verlauf` · `/api/kennzahlen/gewerke` | Cockpits der Leitung |
| GET | `/api/berichte/rueckblick?objektId=1&zeitraum=2026-11` · `/api/berichte/ausblick?objektId=1&zeitraum=2027-q1` | Berichte für Monat, Quartal (`2026-q4`) oder Jahr (`2026`), mit `einheitId` statt `objektId` über alle Objekte |
| GET/POST | `/api/portal/:token` · `/api/portal/:token/anmelden` · `/api/portal/:token/upload` | Nachunternehmer-Portal (Zugangscode je Firma im Kopf `X-Zugangscode`) |
| GET/POST/DELETE | `/api/objekte/:id/portal-zugaenge[/:nachunternehmerId]` | Zugangscodes ansehen, erzeugen, sperren (Objektleitung) |

## Bekannte Grenzen des Prototyps

- Die Niederlassung sieht nur zu und setzt Ziele. Freigeben, erinnern und Objekte verwalten macht die Bereichsleitung, Arbeit im Objekt nur die Objektleitung.
- Drei Demo-Konten, je Ebene eines; die übrigen Objektleitungen sind erfunden und können sich nicht anmelden. Die Bereichsleitung kann weitere Objektleitungen anlegen. Konten für die Leitung, Passwort ändern und Konten löschen lassen sich noch nicht in der Oberfläche anlegen. Sessions liegen im Arbeitsspeicher (nach einem Neustart neu einloggen).
- Termine reichen 24 Monate ab Planstart; liegt die nächste Frist dahinter (z. B. SV-Prüfung alle 36 Monate), wird sie trotzdem angelegt.
- Der Upload-Link gilt je Objekt; jede Firma meldet sich dort mit ihrem eigenen Zugangscode an.
- Eine Unterschrift als Bild im PDF erkennt die Textsuche nicht. PROOFM meldet dann „nicht gefunden“, lehnt den Bericht aber nicht ab.
- Kein eigenes HTTPS (auf Render übernimmt das der Hoster). Für eine eigene öffentliche Installation mit docker-compose einen HTTPS-Proxy vor nginx setzen, der den Host-Kopf unverändert weitergibt (die Subdomain entscheidet über die Rolle) und `X-Forwarded-Proto` setzt, dazu `TRUST_PROXY=2`. Das Sitzungs-Cookie ist dann automatisch nur verschlüsselt gültig. Ein eigenes, langes `DEMO_PASSWORT` wählen.
- Sicherheit (geprüft am 15.12.2026): Alle SQL-Abfragen mit Platzhaltern; jede Route prüft Rolle und Sicht im Backend; hochgeladene Dateien werden mit dem Typ ihrer Endung, `nosniff` und ohne Skripte ausgeliefert; schreibende Anfragen von fremden Seiten (Origin) werden abgewiesen; Sicherheitsköpfe in `frontend/nginx.conf`. Details in `backend/test/sicherheit.test.js`.

