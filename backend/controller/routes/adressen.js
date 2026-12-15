"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { mitSicht } from "../middleware/zugriff.js";
import * as adresseModel from "../../model/adresseModel.js";
import * as cockpitModel from "../../model/cockpitModel.js";
import * as db from "../../model/database.js";
import { kennzahlen } from "../lib/plan.js";
import { vorwarnungFuer } from "../../model/einstellungenModel.js";

const router = express.Router();

// API-Endpunkt: Ebenen-Teil einer Adresse in IDs auflösen und Berechtigung prüfen (200, 403, 404)
// ?pfad=/rhein-main/frankfurt/mainzer-landstrasse&anlage=az-0417
router.get("/api/aufloesen", requireAuth, (req, res) => {
  const segmente = String(req.query.pfad || "")
    .split("/")
    .filter(Boolean)
    .slice(0, 3);
  const ergebnis = adresseModel.aufloesen(segmente, req.query.anlage || null, req.session.user);
  const { status, ...rest } = ergebnis;
  if (status === 404) return res.status(404).json({ success: false, message: "Diese Adresse gibt es nicht.", ...rest });
  if (status === 403) return res.status(403).json({ success: false, message: "Für diese Ebene haben Sie keinen Zugriff.", ...rest });
  res.json({ success: true, ...rest });
});

// API-Endpunkt: Zahlen für Reiter, Seitenleiste und Banner (alle eigenen Objekte, eine Einheit oder ein Objekt)
router.get("/api/zaehler", requireAuth, mitSicht, (req, res) => {
  const zeilen = db.getZaehlerJeObjekt(req.objektIds);
  const summe = (feld) => zeilen.reduce((s, z) => s + z[feld], 0);
  const k = kennzahlen(db.getAlleTermine(req.objektIds), undefined, vorwarnungFuer(req));
  const entscheidungen = Number(req.query.einheitId) ? cockpitModel.entscheidungen(req.objektIds).filter((e) => e.offen).length : 0;
  res.json({
    success: true,
    zaehler: {
      entscheidungen,
      objekte: zeilen.length,
      anlagen: summe("anlagen"),
      prueffaelle: summe("prueffaelle"),
      maengelOffen: summe("maengel_offen"),
      maengelFreigabe: summe("maengel_freigabe"),
      ueberfaellig: k.rot,
      beauftragen: k.gelb,
    },
  });
});

export default router;
