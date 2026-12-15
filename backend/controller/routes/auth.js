"use strict";

import express from "express";
import rateLimit from "express-rate-limit";
import * as authModel from "../../model/authModel.js";
import * as claude from "../lib/claude.js";
import { oberflaecheVon, hostVon } from "../lib/oberflaeche.js";
import * as einstellungenModel from "../../model/einstellungenModel.js";

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 50,
  message: { success: false, message: "Zu viele Login-Versuche. Bitte in ein paar Minuten erneut versuchen." },
});

// API-Endpunkt: Login. Die Subdomain bestimmt die Rolle (objekt.…, bereich.…, niederlassung.…).
router.post("/api/login", loginLimiter, (req, res) => {
  const { email, passwort } = req.body || {};
  const oberflaeche = oberflaecheVon(hostVon(req));
  if (!oberflaeche) return res.status(400).json({ success: false, message: "Bitte melden Sie sich über die Adresse Ihrer Ebene an, z. B. objekt.…" });
  const result = authModel.login(email, passwort, oberflaeche.rolle);
  if (!result.success) return res.status(401).json(result);
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ success: false, message: "Session konnte nicht erstellt werden." });
    req.session.user = result.user;
    res.json({ success: true, user: result.user });
  });
});

// API-Endpunkt: Logout
router.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ success: true });
  });
});

// API-Endpunkt: Session prüfen (steuert im Frontend, ob die Login-Seite gezeigt wird)
router.get("/api/session", (req, res) => {
  const user = req.session.user || null;
  res.json({
    loggedIn: Boolean(user),
    user,
    // objekt | bereich | niederlassung, null = Adresse ohne Ebene (das Frontend zeigt den Wegweiser)
    oberflaeche: oberflaecheVon(hostVon(req))?.id ?? null,
    kiAktiv: claude.istAktiv(),
    // Startseite nach der Anmeldung (Einstellungen › Startseite)
    startseite: user ? einstellungenModel.startseiteFuer(user) : null,
    // Adresse der eigenen Ebene, Basis für Reiter und Brotkrumen; null = Objektleitung ohne Objekt
    heim: user ? einstellungenModel.heimFuer(user) : null,
  });
});

export default router;
