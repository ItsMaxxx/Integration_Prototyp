"use strict";

import express from "express";
import rateLimit from "express-rate-limit";
import * as authModel from "../../model/authModel.js";
import * as claude from "../lib/claude.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import * as einstellungenModel from "../../model/einstellungenModel.js";

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 50,
  message: { success: false, message: "Zu viele Login-Versuche. Bitte in ein paar Minuten erneut versuchen." },
});

// API-Endpunkt: Login
router.post("/api/login", loginLimiter, (req, res) => {
  const { email, passwort } = req.body || {};
  const result = authModel.login(email, passwort);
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

// API-Endpunkt: „Ansicht als“ – zwischen den eigenen Rollen wechseln
router.post("/api/ansicht", requireAuth, (req, res) => {
  const user = authModel.wechsleAnsicht(req.session.user, Number(req.body?.ansichtId));
  if (!user) return res.status(403).json({ success: false, message: "Diese Rolle haben Sie nicht." });
  req.session.user = user;
  res.json({ success: true, startseite: einstellungenModel.startseiteFuer(user) });
});

// API-Endpunkt: Session prüfen (steuert im Frontend, ob die Login-Seite gezeigt wird)
router.get("/api/session", (req, res) => {
  const user = req.session.user || null;
  res.json({
    loggedIn: Boolean(user),
    user,
    kiAktiv: claude.istAktiv(),
    // Startseite nach der Anmeldung (Einstellungen › Startseite)
    startseite: user ? einstellungenModel.startseiteFuer(user) : null,
    // Oberste Ebene der aktiven Rolle, Basis für Reiter und Brotkrumen
    heim: user ? einstellungenModel.heimFuer(user) : null,
  });
});

export default router;
