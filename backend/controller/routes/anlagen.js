"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireObjektleitung, requireZugriff } from "../middleware/zugriff.js";
import * as db from "../../model/database.js";
import { mitAmpel } from "../lib/plan.js";
import { erzeugeStichworte } from "../lib/fachbegriffe.js";
import { vorwarnungFuer } from "../../model/einstellungenModel.js";

const router = express.Router();

const TEXTFELDER = ["bezeichnung", "gewerk", "standort", "equipment_nr", "hersteller", "pruforganisation", "ansprechpartner"];

// API-Endpunkt: eine Anlage mit Stammdaten, Leistungen (inkl. Termine), Nachweisen und Mängeln
router.get("/api/anlagen/:id", requireAuth, requireZugriff("anlage"), (req, res) => {
  const anlage = db.getAnlageById(Number(req.params.id));
  const termine = mitAmpel(db.getTermineByObjekt(anlage.objekt_id).filter((t) => t.anlage_id === anlage.id), undefined, vorwarnungFuer(req));
  const leistungen = db
    .getPositionenByObjekt(anlage.objekt_id)
    .filter((p) => p.anlage_id === anlage.id)
    .map((p) => ({ ...p, termine: termine.filter((t) => t.position_id === p.id) }));
  const nachweise = db
    .getProtokolle({ objektId: anlage.objekt_id })
    .filter((p) => p.anlage_id === anlage.id)
    .map(({ vorschlaege, pflichtangaben, anhaenge, ...p }) => p);
  const maengel = db.getMaengel({ objektId: anlage.objekt_id }).filter((m) => m.anlage_id === anlage.id);
  res.json({ success: true, anlage: { ...anlage, leistungen, nachweise, maengel } });
});

// API-Endpunkt: Stammdaten pflegen (Equipment-Nr. hilft der Zuordnung)
router.patch("/api/anlagen/:id", requireAuth, requireObjektleitung, requireZugriff("anlage"), (req, res) => {
  const anlage = db.getAnlageById(Number(req.params.id));
  const neu = { ...anlage };
  for (const feld of TEXTFELDER) {
    if (req.body?.[feld] !== undefined) neu[feld] = String(req.body[feld] ?? "").trim() || null;
  }
  if (!neu.bezeichnung) return res.status(400).json({ success: false, message: "Die Bezeichnung darf nicht leer sein." });
  if (req.body?.baujahr !== undefined) {
    const jahr = req.body.baujahr === "" || req.body.baujahr === null ? null : Number(req.body.baujahr);
    if (jahr !== null && (!Number.isInteger(jahr) || jahr < 1900 || jahr > 2100)) {
      return res.status(400).json({ success: false, message: "Baujahr bitte als Jahreszahl angeben." });
    }
    neu.baujahr = jahr;
  }
  neu.stichworte = erzeugeStichworte(neu.bezeichnung, neu.standort, neu.gewerk);
  db.updateAnlage(anlage.id, neu);
  res.json({ success: true });
});

// API-Endpunkt: eigene Vorwarnzeit einer Leistung (null = persönliche Einstellung gilt)
router.patch("/api/positionen/:id/vorwarnung", requireAuth, requireObjektleitung, requireZugriff("position"), (req, res) => {
  const monate = req.body?.monate;
  if (monate !== null && (!Number.isInteger(monate) || monate < 1 || monate > 24)) {
    return res.status(400).json({ success: false, message: "Vorwarnzeit bitte in Monaten zwischen 1 und 24 angeben." });
  }
  // Monate → Tage (30 je Monat); null setzt auf die persönliche Einstellung zurück
  const geaendert = db.updatePositionVorwarnung(Number(req.params.id), monate === null ? null : monate * 30);
  res.status(geaendert ? 200 : 404).json({ success: Boolean(geaendert) });
});

export default router;
