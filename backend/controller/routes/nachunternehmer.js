"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { mitSicht, requireNichtNiederlassung } from "../middleware/zugriff.js";
import * as nachunternehmerModel from "../../model/nachunternehmerModel.js";

const router = express.Router();

const antworte = (res, result) => res.status(result.success ? 200 : result.status).json(result);

// API-Endpunkt: alle Firmen für die Vergabe; Kontaktdaten nur von Firmen der eigenen Objekte (kontakt: true)
router.get("/api/nachunternehmer", requireAuth, mitSicht, (req, res) => {
  res.json({ success: true, nachunternehmer: nachunternehmerModel.liste(req.objektIds) });
});

router.post("/api/nachunternehmer", requireAuth, requireNichtNiederlassung, (req, res) => {
  const result = nachunternehmerModel.anlegen(req.body);
  if (!result.success) return antworte(res, result);
  res.status(201).json(result);
});

router.put("/api/nachunternehmer/:id", requireAuth, requireNichtNiederlassung, mitSicht, (req, res) => {
  antworte(res, nachunternehmerModel.aendern(Number(req.params.id), req.body, req.objektIds));
});

router.delete("/api/nachunternehmer/:id", requireAuth, requireNichtNiederlassung, mitSicht, (req, res) => {
  antworte(res, nachunternehmerModel.loeschen(Number(req.params.id), req.objektIds));
});

export default router;
