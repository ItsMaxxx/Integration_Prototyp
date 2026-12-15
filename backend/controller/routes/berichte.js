"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { mitSicht } from "../middleware/zugriff.js";
import * as db from "../../model/database.js";
import * as berichtModel from "../../model/berichtModel.js";

const router = express.Router();

// API-Endpunkte: Daten der Berichte. ?objektId=1 oder ?einheitId=3, &zeitraum=2026-11 | 2026-q4 | 2026
// Ohne Zeitraum: Rückblick auf den letzten Monat, Ausblick auf das nächste Quartal
for (const art of ["rueckblick", "ausblick"]) {
  router.get(`/api/berichte/${art}`, requireAuth, mitSicht, (req, res) => {
    const { objektId, einheitId, zeitraum } = req.query;
    if (!Number(objektId) && !Number(einheitId)) return res.status(400).json({ success: false, message: "objektId oder einheitId angeben." });
    const einheit = Number(objektId) ? null : db.getAlleEinheiten().find((e) => e.id === Number(einheitId));
    const result = berichtModel[art](req.objektIds, zeitraum ? String(zeitraum) : null, einheit);
    res.status(result.success ? 200 : 400).json(result);
  });
}

export default router;
