"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import * as db from "../../model/database.js";
import * as objektModel from "../../model/objektModel.js";
import { mitAmpel } from "../lib/plan.js";
import { vorwarnungFuer } from "../../model/einstellungenModel.js";

const router = express.Router();

// API-Endpunkt: Portfolio-Übersicht (Baustein 4: Eskalation & Ampel, Northstar)
router.get("/api/dashboard", requireAuth, (req, res) => {
  const vorwarnung = vorwarnungFuer(req);
  const objekte = objektModel.listeMitKennzahlen(vorwarnung);

  // Eskalationsliste: alles, was rot (überfällig) oder gelb (Vorwarnzeit läuft, noch nicht vergeben) ist
  const eskalationen = mitAmpel(db.getAlleTermine(), undefined, vorwarnung)
    .filter((t) => t.ampel === "rot" || t.ampel === "gelb")
    .sort((a, b) => a.faellig_am.localeCompare(b.faellig_am));

  // Northstar: automatisch zugeordnete Nachweise pro Woche + Automatisierungsgrad (Input-Metrik)
  const statistik = Object.fromEntries(db.getZuordnungsStatistik().map((s) => [s.zuordnung, s.anzahl]));
  const zugeordnet = (statistik.auto || 0) + (statistik.manuell || 0);
  const automatisierungsgrad = zugeordnet === 0 ? null : Math.round(((statistik.auto || 0) / zugeordnet) * 100);

  res.json({
    success: true,
    objekte,
    eskalationen,
    northstar: {
      wochen: db.getAutoZuordnungenProWoche(),
      automatisierungsgrad,
      pruefen: statistik.pruefen || 0,
    },
    offeneMaengel: db.getMaengel({ status: "offen" }).length,
  });
});

export default router;
