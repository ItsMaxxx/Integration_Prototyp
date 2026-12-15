"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { mitSicht } from "../middleware/zugriff.js";
import * as einstellungenModel from "../../model/einstellungenModel.js";
import * as db from "../../model/database.js";
import * as mail from "../lib/mail.js";
import { mitAmpel } from "../lib/plan.js";

const router = express.Router();

// API-Endpunkt: persönliche Einstellungen der angemeldeten Person
router.get("/api/einstellungen", requireAuth, (req, res) => {
  res.json({
    success: true,
    einstellungen: einstellungenModel.einstellungenFuer(req.session.user),
    benachrichtigungen: einstellungenModel.BENACHRICHTIGUNGEN,
    mailAktiv: mail.istAktiv(),
  });
});

router.put("/api/einstellungen", requireAuth, (req, res) => {
  const result = einstellungenModel.speichern(req.session.user.id, req.body || {});
  if (!result.success) return res.status(400).json(result);
  res.json({ success: true, einstellungen: einstellungenModel.einstellungenFuer(req.session.user) });
});

// API-Endpunkt: Was würde eine andere Vorwarnzeit bewirken? (Vorschau vor dem Speichern)
// ?monate=6&wartung=2 → Anzahl gelber Termine, davon SV-Prüfungen
router.get("/api/einstellungen/wirkung", requireAuth, mitSicht, (req, res) => {
  const monate = Number(req.query.monate);
  const wartung = Number(req.query.wartung) || null;
  if (!Number.isInteger(monate) || monate < 1 || monate > 24) {
    return res.status(400).json({ success: false, message: "monate muss zwischen 1 und 24 liegen." });
  }
  const gelb = mitAmpel(db.getAlleTermine(req.objektIds), undefined, wartung ? { standard: monate, wartung } : monate).filter(
    (t) => t.ampel === "gelb",
  );
  res.json({ success: true, gelb: gelb.length, svPruefungen: gelb.filter((t) => t.art === "sv_pruefung").length });
});

export default router;
