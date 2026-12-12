"use strict";

import express from "express";
import rateLimit from "express-rate-limit";
import { protokollUpload, handleUpload } from "../lib/upload.js";
import * as protokollModel from "../../model/protokollModel.js";
import * as db from "../../model/database.js";

// Nachunternehmer-Portal: Upload ohne Login über einen geheimen Link je Objekt
const router = express.Router();

const portalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: { success: false, message: "Zu viele Uploads. Bitte später erneut versuchen." },
});

// Bewusst nur Name + Adresse – keine Positionen oder Fristen nach außen geben
router.get("/api/portal/:token", portalLimiter, (req, res) => {
  const objekt = db.getObjektByPortalToken(req.params.token);
  if (!objekt) return res.status(404).json({ success: false, message: "Ungültiger Link." });
  res.json({ success: true, objekt: { name: objekt.name, adresse: objekt.adresse } });
});

router.post(
  "/api/portal/:token/upload",
  portalLimiter,
  handleUpload(protokollUpload.array("dateien", 10)),
  async (req, res) => {
    const objekt = db.getObjektByPortalToken(req.params.token);
    if (!objekt) return res.status(404).json({ success: false, message: "Ungültiger Link." });
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: "Keine Dateien hochgeladen." });
    }
    const absender = String(req.body?.absender || "").slice(0, 120) || null;
    // Der Betrieb bekommt je Datei eine Eingangsnummer und den Check der Pflichtangaben, aber keine Zuordnung,
    // Fristen oder Positionen: Der Link gilt für das ganze Objekt, also für alle beauftragten Firmen.
    const ergebnisse = [];
    for (const datei of req.files) {
      const r = await protokollModel.verarbeite({ objektId: objekt.id, datei, quelle: "portal", absender });
      ergebnisse.push(
        r.success
          ? { success: true, dateiname: datei.originalname, eingangsnummer: r.protokoll.nummer, eingegangenAm: r.protokoll.eingegangen_am, pflichtangaben: r.protokoll.pflichtangaben }
          : { success: false, dateiname: datei.originalname, message: "Die Datei konnte nicht gelesen werden. Bitte erneut versuchen." },
      );
    }
    const ok = ergebnisse.filter((e) => e.success).length;
    res.json({ success: ok > 0, message: `${ok} von ${req.files.length} Datei(en) eingegangen.`, ergebnisse });
  },
);

// Fehlende Seite zu einem eigenen Upload nachreichen (Eingangsnummer + Link des Objekts)
router.post("/api/portal/:token/nachreichen/:nummer", portalLimiter, handleUpload(protokollUpload.single("datei")), async (req, res) => {
  const objekt = db.getObjektByPortalToken(req.params.token);
  const protokoll = objekt && db.getPortalProtokoll(objekt.id, req.params.nummer);
  if (!protokoll) return res.status(404).json({ success: false, message: "Zu dieser Eingangsnummer gibt es keinen Bericht." });
  if (!req.file) return res.status(400).json({ success: false, message: "Keine Datei hochgeladen." });
  const result = await protokollModel.reicheNach(protokoll, req.file);
  res.status(result.success ? 200 : 500).json(result);
});

export default router;
