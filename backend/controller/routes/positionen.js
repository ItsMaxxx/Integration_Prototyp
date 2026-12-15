"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireObjektleitung, requireZugriff } from "../middleware/zugriff.js";
import * as db from "../../model/database.js";
import { darfZuweisen } from "../../model/nachunternehmerModel.js";
import { sichtbareObjekte } from "../../model/zugriffModel.js";

const router = express.Router();

// API-Endpunkt: Disposition einer Position ändern (intern ↔ extern, Kostenstelle, Nachunternehmer)
router.patch("/api/positionen/:id", requireAuth, requireObjektleitung, requireZugriff("position"), (req, res) => {
  const { verantwortung, kostenstelle, nachunternehmerId } = req.body || {};
  if (!["intern", "extern"].includes(verantwortung)) {
    return res.status(400).json({ success: false, message: "Verantwortung muss 'intern' oder 'extern' sein." });
  }
  const firma = verantwortung === "extern" ? Number(nachunternehmerId) || null : null;
  if (firma && !darfZuweisen(firma, sichtbareObjekte(req.session.user))) {
    return res.status(403).json({ success: false, message: "Diese Firma arbeitet nicht in Ihren Objekten." });
  }
  const geaendert = db.updatePositionDisposition(Number(req.params.id), {
    verantwortung,
    kostenstelle: verantwortung === "intern" ? String(kostenstelle || "").trim().slice(0, 60) || null : null,
    nachunternehmerId: firma,
  });
  res.status(geaendert ? 200 : 404).json({ success: Boolean(geaendert) });
});

// API-Endpunkt: Position löschen (Termine per CASCADE; eine Anlage ohne Leistung wird mit entfernt)
router.delete("/api/positionen/:id", requireAuth, requireObjektleitung, requireZugriff("position"), (req, res) => {
  const position = db.getPositionById(Number(req.params.id));
  if (!position) return res.status(404).json({ success: false });
  db.transaction(() => {
    db.deletePosition(position.id);
    db.deleteLeereAnlagen(position.objekt_id);
  });
  res.json({ success: true });
});

export default router;
