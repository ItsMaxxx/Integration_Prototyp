"use strict";

// Daten aus der .env laden und überprüfen
// Lokal liegt die .env im Projekt-Root, im Container kommen die Variablen über env_file
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env"), override: false, quiet: true, encoding: "utf8" });
// override: false -> Variablen aus docker-compose (environment) haben Vorrang vor der .env

import { checkAllEnv } from "./lib/env.js";
import { hostVon } from "./lib/oberflaeche.js";
if (checkAllEnv()) {
  throw new Error("Fehlende oder ungültige ENV-Variablen in der .env-Datei.");
}

import express from "express";
import { execFileSync } from "child_process";
// execFileSync wird genutzt, um in app.listen() Fehlerinformationen auszugeben, wenn der Port nicht frei ist
import { styleText } from "node:util";

// Dynamische Imports: database.js liest DB_PATH beim Laden – erst nach dotenv/checkAllEnv
const { default: sessionMiddleware } = await import("./middleware/session.js");
const { default: authRouter } = await import("./routes/auth.js");
const { default: dashboardRouter } = await import("./routes/dashboard.js");
const { default: objekteRouter } = await import("./routes/objekte.js");
const { default: lvRouter } = await import("./routes/lv.js");
const { default: positionenRouter } = await import("./routes/positionen.js");
const { default: protokolleRouter } = await import("./routes/protokolle.js");
const { default: nachunternehmerRouter } = await import("./routes/nachunternehmer.js");
const { default: portalRouter } = await import("./routes/portal.js");
const { default: adressenRouter } = await import("./routes/adressen.js");
const { default: einstellungenRouter } = await import("./routes/einstellungen.js");
const { default: anlagenRouter } = await import("./routes/anlagen.js");
const { default: cockpitRouter } = await import("./routes/cockpit.js");
const { default: maengelRouter } = await import("./routes/maengel.js");
const { default: berichteRouter } = await import("./routes/berichte.js");
const { seedDemoBenutzer, seedDemoRollen } = await import("../model/authModel.js");
const { seedDemo } = await import("../scripts/seed.js");
const claude = await import("./lib/claude.js");
const mail = await import("./lib/mail.js");
const { starteJob } = await import("../model/erinnerungModel.js");

// Beim ersten Start: Demo-Benutzer + Demo-Objekte anlegen
seedDemoBenutzer();
seedDemo();
seedDemoRollen();

const app = express();

// Schreibende Anfragen nur von der eigenen Adresse. Browser senden bei POST, PUT, PATCH und DELETE den Kopf Origin;
// passt er nicht zum Host, kommt die Anfrage von einer fremden Seite (Cross-Site Request Forgery).
function nurEigeneSeite(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (!origin) return next();
  let hostname = null;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    // „null“ oder unlesbar: abweisen
  }
  if (hostname && hostname === hostVon(req)) return next();
  res.status(403).json({ success: false, message: "Anfrage von einer fremden Seite abgewiesen." });
}
// Hoster wie Render geben den Port über PORT vor; lokal/docker-compose gilt APP_PORT
const port = process.env.PORT || process.env.APP_PORT;

// Hinter nginx: echte Client-IP für das Rate-Limiting. TRUST_PROXY = Zahl der Proxys davor (docker-compose: 1, mit einem
// weiteren Proxy für HTTPS davor: 2). Ohne Proxy bleibt es aus, sonst könnte jeder per X-Forwarded-For eine neue Adresse
// vortäuschen und die Sperren für Fehlversuche umgehen.
const proxys = Number(process.env.TRUST_PROXY) || 0;
if (proxys > 0) app.set("trust proxy", proxys);
app.disable("x-powered-by");

// Nur JSON (und Multipart für Uploads): Ein Formular einer fremden Seite kommt so gar nicht erst an
app.use(express.json({ limit: "2mb" }));
app.use(nurEigeneSeite);
app.use(sessionMiddleware);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Router einhängen
app.use(authRouter);            // Login, Logout, Session-Check
app.use(dashboardRouter);       // Portfolio, Eskalationen, Northstar
app.use(objekteRouter);         // Objekte + Detail (Anlagen, Termine), Termine, Vorschau
app.use(lvRouter);              // LV-Ingestion
app.use(positionenRouter);      // Disposition intern/extern
app.use(protokolleRouter);      // Nachweis-Engine, Prüffälle
app.use(nachunternehmerRouter); // Stammdaten Nachunternehmer
app.use(portalRouter);          // Upload-Portal ohne Login
app.use(adressenRouter);        // Adressen auflösen, Zähler für Navigation
app.use(einstellungenRouter);   // persönliche Einstellungen (Vorwarnzeit, Startseite)
app.use(anlagenRouter);         // Anlage mit Stammdaten, Vorwarnzeit je Leistung
app.use(cockpitRouter);         // Cockpits und Kennzahlen für Niederlassungs- und Bereichsleitung
app.use(maengelRouter);         // Mängel mit Statuskette und Freigabe
app.use(berichteRouter);        // Rückblick und Ausblick

// Unbekannte API-Routen als JSON beantworten
app.use("/api", (req, res) => res.status(404).json({ success: false, message: "Endpunkt nicht gefunden." }));

// Nur in der Ein-Container-Variante (Dockerfile im Projekt-Root): gebaute Oberfläche selbst ausliefern.
// Im docker-compose-Betrieb übernimmt das nginx, dann ist FRONTEND_DIR nicht gesetzt.
if (process.env.FRONTEND_DIR) {
  const frontendDir = path.resolve(process.env.FRONTEND_DIR);
  app.use(express.static(frontendDir));
  // React-Router: alle anderen Pfade liefern die SPA aus
  app.get("*", (req, res) => res.sendFile(path.join(frontendDir, "index.html")));
}

// Letzte Absicherung: unerwartete Fehler als JSON statt Stacktrace
app.use((err, req, res, next) => {
  // Unlesbares JSON oder zu großer Rumpf: Fehler der Anfrage, nicht des Servers
  if (err.type === "entity.parse.failed") return res.status(400).json({ success: false, message: "Die Anfrage ist kein gültiges JSON." });
  if (err.type === "entity.too.large") return res.status(413).json({ success: false, message: "Die Anfrage ist zu groß." });
  console.error(styleText("red", "Unerwarteter Fehler: " + err.message));
  res.status(500).json({ success: false, message: "Interner Serverfehler." });
});

// Ist der Port verfügbar?
const server = app.listen(port, () => {
  console.log(styleText("green", `PROOFM-Backend bereit auf Port ${port}`));
  console.log(
    styleText(
      claude.istAktiv() ? "green" : "yellow",
      claude.istAktiv()
        ? `KI-Unterstützung aktiv (${process.env.CLAUDE_MODEL || "claude-opus-5-5"})`
        : "Kein ANTHROPIC_API_KEY – LV-Extraktion und Matching laufen regelbasiert.",
    ),
  );
  if (!mail.istAktiv()) console.log(styleText("yellow", "Kein SMTP_HOST – E-Mail-Erinnerungen stehen nur im Log."));
  starteJob();
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(styleText("red", `Port ${port} ist bereits belegt.`));
    try {
      // Windows → netstat, sonst (macOS/Linux) → lsof
      const info =
        process.platform === "win32"
          ? execFileSync("netstat", ["-ano"])
              .toString()
              .split("\n")
              .filter((l) => l.includes(`:${port}`))
              .join("\n")
              .trim()
          : execFileSync("lsof", ["-i", `:${port}`])
              .toString()
              .trim();
      console.error(styleText("yellow", `Belegender Prozess:\n${info}`));
    } catch {
      console.error(styleText("yellow", "Prozess-Info konnte nicht ermittelt werden."));
    }
    process.exit(1);
  } else {
    throw err;
  }
});
