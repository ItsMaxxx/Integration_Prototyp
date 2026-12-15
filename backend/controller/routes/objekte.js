"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireZugriff, requireBereichsleitung, requireLeitung, mitSicht } from "../middleware/zugriff.js";
import * as objektModel from "../../model/objektModel.js";
import * as objektleitungModel from "../../model/objektleitungModel.js";
import { vorwarnungFuer } from "../../model/einstellungenModel.js";
import * as db from "../../model/database.js";

const router = express.Router();

// API-Endpunkt: alle sichtbaren Objekte mit Ampel + Nachweisquote, optional ?einheitId=
router.get("/api/objekte", requireAuth, mitSicht, (req, res) => {
  const objekte = objektModel.listeMitKennzahlen(req.objektIds, vorwarnungFuer(req));
  // Den Upload-Link (portal_token) bekommt nur die Objektleitung; die Leitung braucht ihn nicht
  const mitLink = req.session.user.rolle === "objektleitung";
  res.json({ success: true, objekte: mitLink ? objekte.map((o) => ({ ...o, portal_token: db.getPortalToken(o.id) })) : objekte });
});

// API-Endpunkt: Objekt anlegen (nur Bereichsleitung)
router.post("/api/objekte", requireAuth, requireBereichsleitung, (req, res) => {
  const result = objektModel.anlegen(req.body || {}, req.session.user);
  res.status(result.success ? 201 : 400).json(result);
});

// API-Endpunkte: Objektleitungen der eigenen Objekte und freie, neues Konto, Zuweisung (anlegen und zuweisen nur Bereichsleitung)
router.get("/api/objektleitungen", requireAuth, requireLeitung, mitSicht, (req, res) => {
  res.json({ success: true, objektleitungen: objektleitungModel.liste(req.objektIds) });
});
router.post("/api/objektleitungen", requireAuth, requireBereichsleitung, (req, res) => {
  const result = objektleitungModel.anlegen(req.body);
  res.status(result.success ? 201 : result.status).json(result);
});
router.put("/api/objekte/:id/objektleitung", requireAuth, requireBereichsleitung, requireZugriff("objekt"), (req, res) => {
  const result = objektleitungModel.zuweisen(Number(req.params.id), Number(req.body?.benutzerId) || null);
  res.status(result.success ? 200 : result.status).json(result);
});

// API-Endpunkt: Objekt-Detail (Anlagen, Positionen, Termine, LV-Dokumente)
router.get("/api/objekte/:id", requireAuth, requireZugriff("objekt"), (req, res) => {
  const objekt = objektModel.detail(Number(req.params.id), vorwarnungFuer(req));
  if (!objekt) return res.status(404).json({ success: false, message: "Objekt nicht gefunden." });
  res.json({ success: true, objekt });
});

// API-Endpunkt: Objekt löschen (nur Bereichsleitung; inkl. Anlagen, Positionen, Termine, Protokolle per CASCADE)
router.delete("/api/objekte/:id", requireAuth, requireBereichsleitung, requireZugriff("objekt"), (req, res) => {
  const geloescht = db.deleteObjekt(Number(req.params.id));
  res.status(geloescht ? 200 : 404).json({ success: Boolean(geloescht) });
});

// API-Endpunkt: alle Termine mit Ampel (Termine-Modul, Übersicht), Filter objektId oder einheitId (ohne = alle eigenen Objekte)
router.get("/api/termine", requireAuth, mitSicht, (req, res) => {
  res.json({ success: true, termine: objektModel.termineFuer({ objektIds: req.objektIds, vorwarnungMonate: vorwarnungFuer(req) }) });
});

// API-Endpunkt: anstehende Wartungen und SV-Prüfungen der nächsten 3, 6, 9 oder 12 Monate
// Filter: objektId oder einheitId (ohne = alle eigenen Objekte). Überfälliges steht nicht in der Vorschau.
router.get("/api/vorschau", requireAuth, mitSicht, (req, res) => {
  const monate = Number(req.query.monate) || 6;
  if (![3, 6, 9, 12].includes(monate)) {
    return res.status(400).json({ success: false, message: "monate muss 3, 6, 9 oder 12 sein." });
  }
  res.json({ success: true, monate, vorschau: objektModel.vorschauFuer({ objektIds: req.objektIds, monate, vorwarnungMonate: vorwarnungFuer(req) }) });
});

export default router;
