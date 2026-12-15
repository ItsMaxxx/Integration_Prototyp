"use strict";

import express from "express";
import fs from "fs";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireObjektleitung, requireZugriff, mitSicht } from "../middleware/zugriff.js";
import { protokollUpload, handleUpload } from "../lib/upload.js";
import * as protokollModel from "../../model/protokollModel.js";
import * as db from "../../model/database.js";

const router = express.Router();

// API-Endpunkt: Protokolle auflisten (Filter: objektId oder einheitId, zuordnung)
router.get("/api/protokolle", requireAuth, mitSicht, (req, res) => {
  const protokolle = db
    .getProtokolle({ objektIds: req.objektIds, zuordnung: req.query.zuordnung || null })
    .map(protokollModel.mitJson);
  res.json({ success: true, protokolle });
});

// API-Endpunkt: ein Protokoll mit Text und Vorschlägen samt Begründung (Prüffall-Ansicht)
// Kennung als ID oder lesbare Nummer (PR-2026-0184)
router.get("/api/protokolle/:kennung", requireAuth, mitSicht, (req, res) => {
  const kennung = req.params.kennung;
  const id = /^\d+$/.test(kennung) ? Number(kennung) : db.getProtokolle({}).find((p) => p.nummer === kennung)?.id;
  const protokoll = id ? protokollModel.detail(id) : null;
  if (!protokoll) return res.status(404).json({ success: false, message: "Protokoll nicht gefunden." });
  if (!req.objektIds.includes(protokoll.objekt_id)) return res.status(403).json({ success: false, message: "Dafür haben Sie keinen Zugriff." });
  res.json({ success: true, protokoll });
});

// API-Endpunkt: Protokolle hochladen (mehrere Dateien) → Nachweis-Engine (Baustein 4)
router.post(
  "/api/objekte/:id/protokolle",
  requireAuth,
  requireObjektleitung,
  requireZugriff("objekt"),
  handleUpload(protokollUpload.array("dateien", 20)),
  async (req, res) => {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: "Keine Dateien hochgeladen." });
    }
    const ergebnisse = [];
    for (const datei of req.files) {
      ergebnisse.push(await protokollModel.verarbeite({ objektId: Number(req.params.id), datei, quelle: "intern" }));
    }
    res.json({ success: ergebnisse.every((e) => e.success), ergebnisse });
  },
);

// API-Endpunkt: Originaldatei anzeigen (Nachweis gegenüber dem Auftraggeber)
router.get("/api/protokolle/:id/datei", requireAuth, requireZugriff("protokoll"), (req, res) => {
  const protokoll = db.getProtokollById(Number(req.params.id));
  if (!protokoll || !fs.existsSync(protokoll.pfad)) {
    return res.status(404).json({ success: false, message: "Datei nicht gefunden." });
  }
  res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(protokoll.dateiname)}`);
  if (protokoll.mimetype) res.type(protokoll.mimetype);
  res.sendFile(protokoll.pfad);
});

// API-Endpunkt: nachgereichte Seite anzeigen
router.get("/api/anhaenge/:id/datei", requireAuth, requireZugriff("anhang"), (req, res) => {
  const anhang = db.getAnhangById(Number(req.params.id));
  if (!fs.existsSync(anhang.pfad)) return res.status(404).json({ success: false, message: "Datei nicht gefunden." });
  res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(anhang.dateiname)}`);
  if (anhang.mimetype) res.type(anhang.mimetype);
  res.sendFile(anhang.pfad);
});

// API-Endpunkt: Zuordnung bestätigen/korrigieren (Human-in-the-Loop)
router.post("/api/protokolle/:id/bestaetigen", requireAuth, requireObjektleitung, requireZugriff("protokoll"), (req, res) => {
  // terminId (ein Termin) oder terminIds (ein Bericht für mehrere Anlagen)
  const terminIds = Array.isArray(req.body?.terminIds) ? req.body.terminIds : [req.body?.terminId];
  if (!terminIds.some((t) => Number(t))) return res.status(400).json({ success: false, message: "terminId fehlt." });
  const result = protokollModel.bestaetige(Number(req.params.id), terminIds);
  res.status(result.success ? 200 : 400).json(result);
});

// API-Endpunkt: Zuordnung aufheben
router.post("/api/protokolle/:id/aufheben", requireAuth, requireObjektleitung, requireZugriff("protokoll"), (req, res) => {
  const result = protokollModel.aufheben(Number(req.params.id));
  res.status(result.success ? 200 : 400).json(result);
});

// API-Endpunkt: Protokoll löschen (Nachweis wird zurückgenommen)
router.delete("/api/protokolle/:id", requireAuth, requireObjektleitung, requireZugriff("protokoll"), (req, res) => {
  const id = Number(req.params.id);
  const protokoll = db.getProtokollById(id);
  if (!protokoll) return res.status(404).json({ success: false, message: "Protokoll nicht gefunden." });
  const dateien = [protokoll.pfad, ...db.getAnhaenge(id).map((a) => a.pfad)];
  protokollModel.aufheben(id);
  db.deleteProtokoll(id);
  dateien.forEach((pfad) => fs.rm(pfad, { force: true }, () => {}));
  res.json({ success: true });
});

export default router;
