"use strict";

import express from "express";
import rateLimit from "express-rate-limit";
import { protokollUpload, handleUpload, entferneUploads } from "../lib/upload.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireObjektleitung, requireZugriff } from "../middleware/zugriff.js";
import * as protokollModel from "../../model/protokollModel.js";
import * as portalModel from "../../model/portalModel.js";
import { sichtbareObjekte } from "../../model/zugriffModel.js";
import * as db from "../../model/database.js";

// Upload-Seite für Betriebe: ein Link je Objekt, dazu ein Zugangscode je Firma (portalModel.js).
// Ohne gültigen Code nimmt die Seite nichts an; der Bericht trägt den Namen der Firma, deren Code geprüft wurde.
const router = express.Router();

const portalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: { success: false, message: "Zu viele Uploads. Bitte später erneut versuchen." },
});

// Fehlversuche mit dem Zugangscode: höchstens 10 je Viertelstunde und Adresse (erfolgreiche zählen nicht)
const codeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { success: false, message: "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen." },
});

const KEIN_ZUGANG = {
  success: false,
  message: "Der Zugangscode ist ungültig oder gesperrt. Bitte wenden Sie sich an die Objektleitung.",
};

// Prüft Link und Zugangscode vor dem Upload, damit ohne Code keine Datei auf dem Server landet.
// Der Code kommt im Kopf X-Zugangscode (Uploads) oder im JSON-Rumpf (Anmeldung).
function mitZugang(req, res, next) {
  const objekt = db.getObjektByPortalToken(req.params.token);
  if (!objekt) return res.status(404).json({ success: false, message: "Ungültiger Link." });
  const zugang = portalModel.pruefe(objekt.id, req.get("X-Zugangscode") || req.body?.code);
  if (!zugang) return res.status(403).json(KEIN_ZUGANG);
  req.objekt = objekt;
  req.zugang = zugang;
  next();
}

// Nachreichen: Die Eingangsnummer muss zu einem Bericht derselben Firma gehören. Geprüft vor dem Upload, damit eine
// falsche Nummer keine Datei auf dem Server hinterlässt.
function eigenerBericht(req, res, next) {
  const protokoll = db.getPortalProtokoll(req.objekt.id, req.params.nummer);
  // Nach der Firmen-ID, nicht nach dem Namen; Berichte ohne Eintrag (vor den Zugangscodes) sind nicht nachreichbar
  if (!protokoll || db.getPortalEinsender(protokoll.id) !== req.zugang.nachunternehmerId) {
    return res.status(404).json({ success: false, message: "Zu dieser Eingangsnummer gibt es keinen Bericht Ihrer Firma." });
  }
  req.protokoll = protokoll;
  next();
}

// Bewusst nur Name + Adresse – keine Positionen oder Fristen nach außen geben
router.get("/api/portal/:token", portalLimiter, (req, res) => {
  const objekt = db.getObjektByPortalToken(req.params.token);
  if (!objekt) return res.status(404).json({ success: false, message: "Ungültiger Link." });
  res.json({ success: true, objekt: { name: objekt.name, adresse: objekt.adresse } });
});

// Anmeldung mit dem Zugangscode: nennt nur den Namen der eigenen Firma
router.post("/api/portal/:token/anmelden", portalLimiter, codeLimiter, mitZugang, (req, res) => {
  res.json({ success: true, firma: req.zugang.firma });
});

router.post(
  "/api/portal/:token/upload",
  portalLimiter,
  codeLimiter,
  mitZugang,
  handleUpload(protokollUpload.array("dateien", 10)),
  async (req, res) => {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: "Keine Dateien hochgeladen." });
    }
    db.markierePortalZugangGenutzt(req.zugang.zugangId);
    // Der Betrieb bekommt je Datei eine Eingangsnummer und den Check der Pflichtangaben, aber keine Zuordnung,
    // Fristen oder Positionen: Der Link gilt für das ganze Objekt, also für alle beauftragten Firmen.
    const ergebnisse = [];
    for (const datei of req.files) {
      const r = await protokollModel.verarbeite({
        objektId: req.objekt.id,
        datei,
        quelle: "portal",
        absender: req.zugang.firma,
        nachunternehmerId: req.zugang.nachunternehmerId,
      });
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

// Fehlende Seite zu einem eigenen Upload nachreichen (Eingangsnummer + Code derselben Firma)
router.post(
  "/api/portal/:token/nachreichen/:nummer",
  portalLimiter,
  codeLimiter,
  mitZugang,
  eigenerBericht,
  handleUpload(protokollUpload.single("datei")),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, message: "Keine Datei hochgeladen." });
    db.markierePortalZugangGenutzt(req.zugang.zugangId);
    const result = await protokollModel.reicheNach(req.protokoll, req.file);
    if (!result.success) entferneUploads(req);
    res.status(result.success ? 200 : 500).json(result);
  },
);

// Verwaltung der Zugänge im Objekt: ansehen darf jede Rolle mit Sicht auf das Objekt, Codes erzeugen und sperren nur
// die Objektleitung. Der Code steht nur in der Antwort auf das Erzeugen.
router.get("/api/objekte/:id/portal-zugaenge", requireAuth, requireZugriff("objekt"), (req, res) => {
  res.json({ success: true, zugaenge: portalModel.liste(Number(req.params.id)) });
});

router.post("/api/objekte/:id/portal-zugaenge", requireAuth, requireObjektleitung, requireZugriff("objekt"), (req, res) => {
  const result = portalModel.vergib(Number(req.params.id), Number(req.body?.nachunternehmerId), req.session.user, sichtbareObjekte(req.session.user));
  res.status(result.success ? 201 : result.status).json(result);
});

router.delete("/api/objekte/:id/portal-zugaenge/:nachunternehmerId", requireAuth, requireObjektleitung, requireZugriff("objekt"), (req, res) => {
  const result = portalModel.sperre(Number(req.params.id), Number(req.params.nachunternehmerId));
  res.status(result.success ? 200 : result.status).json(result);
});

export default router;
