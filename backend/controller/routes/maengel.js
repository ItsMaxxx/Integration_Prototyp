"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireBereichsleitung, requireObjektleitung, requireZugriff, mitSicht } from "../middleware/zugriff.js";
import * as mangelModel from "../../model/mangelModel.js";
import * as db from "../../model/database.js";

const router = express.Router();

const antworte = (res, result) => res.status(result.success ? 200 : result.status || 400).json(result);

// API-Endpunkt: Mängel der sichtbaren Objekte (Filter: objektId oder einheitId)
router.get("/api/maengel", requireAuth, mitSicht, (req, res) => {
  res.json({ success: true, maengel: db.getMaengel({ objektIds: req.objektIds }).map(mangelModel.mitFreigabe) });
});

// API-Endpunkt: ein Mangel mit Verlauf
router.get("/api/maengel/:id", requireAuth, requireZugriff("mangel"), (req, res) => {
  res.json({ success: true, mangel: mangelModel.detail(Number(req.params.id)) });
});

// API-Endpunkt: Statuswechsel ({ status }) oder Angaben ändern ({ verantwortlich, frist, kategorie, angebotEur })
router.patch("/api/maengel/:id", requireAuth, requireObjektleitung, requireZugriff("mangel"), (req, res) => {
  const id = Number(req.params.id);
  const { status, ...angaben } = req.body || {};
  antworte(res, status ? mangelModel.wechsleStatus(id, status, req.session.user) : mangelModel.aendere(id, angaben, req.session.user));
});

// API-Endpunkt: Angebot über der Freigabegrenze freigeben (nur Bereichsleitung)
router.post("/api/maengel/:id/freigeben", requireAuth, requireBereichsleitung, requireZugriff("mangel"), (req, res) => {
  antworte(res, mangelModel.gibFrei(Number(req.params.id), req.session.user));
});

export default router;
