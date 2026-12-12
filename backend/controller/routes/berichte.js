"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { mitSicht } from "../middleware/zugriff.js";
import * as berichtModel from "../../model/berichtModel.js";

const router = express.Router();

// API-Endpunkt: Daten des Monatsberichts. ?objektId=1&monat=2026-11
router.get("/api/berichte/monat", requireAuth, mitSicht, (req, res) => {
  const objektId = Number(req.query.objektId) || null;
  const monat = String(req.query.monat || "");
  if (!objektId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monat)) {
    return res.status(400).json({ success: false, message: "objektId und monat (z. B. 2026-11) angeben." });
  }
  res.json({ success: true, bericht: berichtModel.monatsbericht(objektId, monat) });
});

export default router;
