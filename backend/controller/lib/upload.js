"use strict";

import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { dateiTyp } from "./dateityp.js";

const uploadRoot = path.resolve(process.env.UPLOAD_DIR);

// Unterordner (lv/, protokolle/) werden bei Bedarf angelegt
function storageFor(unterordner) {
  const ziel = path.join(uploadRoot, unterordner);
  fs.mkdirSync(ziel, { recursive: true });
  return multer.diskStorage({
    destination: ziel,
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
    },
  });
}

const LV_ENDUNGEN = [".pdf", ".xlsx", ".csv", ".txt"];
const PROTOKOLL_ENDUNGEN = [".pdf", ".txt", ".png", ".jpg", ".jpeg"];

function filter(erlaubt) {
  return (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (erlaubt.includes(ext)) cb(null, true);
    else cb(new Error(`Dateityp ${ext || "?"} nicht erlaubt. Erlaubt: ${erlaubt.join(", ")}`));
  };
}

const limits = { fileSize: 20 * 1024 * 1024 };


// Zeigt eine hochgeladene Datei im Browser an. nosniff: Der Browser rät keinen anderen Typ. Bilder und Text laufen
// zusätzlich in einer Sandbox ohne Skripte; PDFs nicht, weil der PDF-Betrachter der Browser in der Sandbox nicht startet.
export function sendeDatei(res, pfad, dateiname) {
  if (!pfad || !path.resolve(pfad).startsWith(uploadRoot + path.sep) || !fs.existsSync(pfad)) {
    return res.status(404).json({ success: false, message: "Datei nicht gefunden." });
  }
  const typ = dateiTyp(pfad);
  const anzeigen = ["application/pdf", "image/png", "image/jpeg", "text/plain; charset=utf-8"].includes(typ);
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (typ !== "application/pdf") res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader("Content-Disposition", `${anzeigen ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(dateiname || "datei")}`);
  res.type(typ);
  res.sendFile(path.resolve(pfad));
}

// Löscht die Dateien einer Anfrage wieder, z. B. wenn sie nach dem Upload abgewiesen wird
export function entferneUploads(req) {
  const dateien = [...(req.files || []), ...(req.file ? [req.file] : [])];
  for (const d of dateien) fs.rm(d.path, { force: true }, () => {});
}
// Browser senden Dateinamen als UTF-8 – sonst werden Umlaute als latin1 gelesen
const defParamCharset = "utf8";

export const lvUpload = multer({ storage: storageFor("lv"), fileFilter: filter(LV_ENDUNGEN), limits, defParamCharset });
export const protokollUpload = multer({
  storage: storageFor("protokolle"),
  fileFilter: filter(PROTOKOLL_ENDUNGEN),
  limits,
  defParamCharset,
});

// Express-Middleware-Wrapper: Multer-Fehler als JSON statt als HTML-Fehlerseite
export function handleUpload(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) {
        entferneUploads(req);
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  };
}
