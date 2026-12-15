"use strict";

import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { mitSicht, requireBereichsleitung, requireEinheit, requireLeitung, requireZugriff } from "../middleware/zugriff.js";
import * as cockpitModel from "../../model/cockpitModel.js";
import * as erinnerungModel from "../../model/erinnerungModel.js";
import * as zugriffModel from "../../model/zugriffModel.js";
import * as db from "../../model/database.js";
import { slugify } from "../lib/slug.js";

const router = express.Router();

// Gewerk als Slug oder als Name (die Terminlisten führen den Namen in der Adresse); slugify lässt einen Slug unverändert
const filterAus = (query) => ({
  gewerk: query.gewerk && query.gewerk !== "alle" ? slugify(query.gewerk) : null,
  leistung: ["sv", "wartung"].includes(query.leistung) ? query.leistung : null,
});

// API-Endpunkt: sichtbare Einheiten mit Nachweisquote
router.get("/api/einheiten", requireAuth, (req, res) => {
  res.json({ success: true, einheiten: cockpitModel.baum(zugriffModel.sichtbareEinheiten(req.session.user)) });
});

// API-Endpunkt: Cockpit einer Niederlassung oder eines Bereichs (Kacheln, Bereiche, Objekte mit Stand).
// ?gewerk=&leistung= filtern die Kennzahlen der Kacheln, nicht den Stand der Objekte.
router.get("/api/cockpit", requireAuth, requireEinheit(), (req, res) => {
  const offen = cockpitModel.entscheidungen(req.objektIds).filter((e) => e.offen);
  res.json({
    success: true,
    ...cockpitModel.cockpit(req.einheit, req.objektIds, filterAus(req.query)),
    entscheidungenOffen: { gesamt: offen.length, freigaben: offen.filter((e) => e.art === "freigabe").length },
  });
});

// API-Endpunkt: ein Objekt in Kennzahlen, ohne einzelne Anlagen und Termine (Objektblatt der Leitung)
router.get("/api/objektblatt/:id", requireAuth, requireLeitung, requireZugriff("objekt"), (req, res) => {
  res.json({ success: true, ...cockpitModel.objektblatt(Number(req.params.id)) });
});

// API-Endpunkt: Kennzahlen eines Objekts für die Übersicht der Objektleitung. ?gewerk=<slug>&leistung=sv|wartung
router.get("/api/objekte/:id/kennzahlen", requireAuth, requireZugriff("objekt"), (req, res) => {
  res.json({ success: true, ...cockpitModel.objektKennzahlen(Number(req.params.id), filterAus(req.query)) });
});

// API-Endpunkt: hochgestufte Fälle eines Bereichs oder einer Niederlassung. Entscheiden (freigeben, erinnern) darf nur
// die Bereichsleitung; die Niederlassung liest sie, um zu sehen, ob in den Bereichen entschieden wird. Sie bekommt dazu
// die Summen je Bereich.
router.get("/api/entscheidungen", requireAuth, requireEinheit(), (req, res) => {
  if (!["bereich", "niederlassung"].includes(req.einheit.typ)) {
    return res.status(400).json({ success: false, message: "Entscheidungen gibt es nur für einen Bereich oder eine Niederlassung." });
  }
  const entscheidungen = cockpitModel.entscheidungen(req.objektIds);
  const bereiche = db
    .getAlleEinheiten()
    .filter((e) => e.typ === "bereich" && (e.id === req.einheit.id || e.parent_id === req.einheit.id))
    .map((b) => ({ id: b.id, name: b.name, slug: b.slug, ...cockpitModel.entscheidungenSumme(entscheidungen.filter((f) => f.bereichId === b.id)) }));
  res.json({ success: true, entscheidungen, bereiche, ziele: zugriffModel.ziele(req.einheit.id) });
});

// API-Endpunkt: Nachweisquote je Monatsende. ?monate=6|12|24&gewerk=brandschutz&leistung=sv|wartung
router.get("/api/kennzahlen/verlauf", requireAuth, requireEinheit(), (req, res) => {
  const monate = Number(req.query.monate) || 12;
  if (![6, 12, 24].includes(monate)) return res.status(400).json({ success: false, message: "monate muss 6, 12 oder 24 sein." });
  res.json({ success: true, monate, ...cockpitModel.verlaufFuer(req.einheit, req.objektIds, { monate, ...filterAus(req.query) }) });
});

// API-Endpunkt: Matrix Gewerk × Bereich bzw. Objekt. ?metrik=ueberfaellig|nicht_beauftragt
router.get("/api/kennzahlen/gewerke", requireAuth, requireEinheit(), (req, res) => {
  const metrik = req.query.metrik === "nicht_beauftragt" ? "nicht_beauftragt" : "ueberfaellig";
  res.json({ success: true, metrik, ...cockpitModel.gewerkeFuer(req.einheit, req.objektIds, metrik) });
});

// API-Endpunkte: Pünktlichkeit je Firma und „Wer macht was wo“
router.get("/api/nachunternehmer/kennzahlen", requireAuth, mitSicht, (req, res) => {
  res.json({ success: true, ...cockpitModel.nachunternehmerFuer(req.objektIds, filterAus(req.query)) });
});
router.get("/api/nachunternehmer/leistungen", requireAuth, mitSicht, (req, res) => {
  res.json({ success: true, leistungen: cockpitModel.werMachtWas(req.objektIds) });
});

// API-Endpunkt: Ziele und Grenzen. Lesen darf jede Person (für ihre Ebene), ändern nur die Leitung für ihre Einheiten.
router.get("/api/ziele", requireAuth, (req, res) => {
  const { user } = req.session;
  const sichtbar = zugriffModel.sichtbareEinheiten(user);
  const einheiten = db.getAlleEinheiten();
  // Objektleitungen sehen die Werte, die für ihre Objekte gelten
  const ids = zugriffModel.istLeitung(user)
    ? sichtbar
    : [...new Set(db.getAlleObjekte(zugriffModel.sichtbareObjekte(user)).map((o) => o.einheit_id))];
  res.json({
    success: true,
    aenderbar: zugriffModel.istLeitung(user),
    einheiten: einheiten
      .filter((e) => ids.includes(e.id))
      .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
      .map((e) => ({
        id: e.id,
        name: e.name,
        typ: e.typ,
        gilt: zugriffModel.ziele(e.id, einheiten),
        eigene: { zielQuote: e.ziel_quote, freigabeGrenzeEur: e.freigabe_grenze_eur, eingreifenUnter: e.eingreifen_unter, prueffallTage: e.prueffall_tage },
      })),
  });
});

const GRENZEN = {
  zielQuote: [1, 100, "Die Ziel-Nachweisquote muss zwischen 1 und 100 % liegen."],
  freigabeGrenzeEur: [0, 1000000, "Die Freigabegrenze muss zwischen 0 und 1.000.000 € liegen."],
  eingreifenUnter: [1, 100, "Die Grenze für „eingreifen“ muss zwischen 1 und 100 % liegen."],
  prueffallTage: [1, 90, "Prüffälle lassen sich nach 1 bis 90 Tagen hochstufen."],
};

router.put("/api/ziele/:id", requireAuth, requireEinheit((req) => req.params.id), (req, res) => {
  const werte = {};
  for (const [feld, [min, max, message]] of Object.entries(GRENZEN)) {
    const wert = req.body?.[feld];
    // leer = Wert der übergeordneten Einheit übernehmen
    if (wert === null || wert === undefined || wert === "") werte[feld] = null;
    else if (Number.isInteger(Number(wert)) && Number(wert) >= min && Number(wert) <= max) werte[feld] = Number(wert);
    else return res.status(400).json({ success: false, message });
  }
  db.updateEinheitZiele(req.einheit.id, werte);
  res.json({ success: true, gilt: zugriffModel.ziele(req.einheit.id) });
});

// API-Endpunkt: Erinnerungen der Leitung, deren Anlass noch besteht. Die Objektleitung sieht ihre eigenen (Hinweis in der
// Übersicht), die Leitung alle ihrer Objekte.
router.get("/api/erinnerungen", requireAuth, mitSicht, (req, res) => {
  const { user } = req.session;
  const erinnerungen = db.getErinnerungenLeitung(req.objektIds);
  res.json({ success: true, erinnerungen: zugriffModel.istLeitung(user) ? erinnerungen : erinnerungen.filter((e) => e.empfaenger_id === user.id) });
});

// API-Endpunkt: Objektleitung an einen Termin oder Prüffall erinnern (nur Bereichsleitung)
router.post("/api/erinnerungen", requireAuth, requireBereichsleitung, (req, res) => {
  const { user } = req.session;
  const terminId = Number(req.body?.terminId) || null;
  const protokollId = terminId ? null : Number(req.body?.protokollId) || null;
  if (!terminId && !protokollId) return res.status(400).json({ success: false, message: "terminId oder protokollId fehlt." });
  const objektId = terminId ? zugriffModel.objektVon("termin", terminId) : zugriffModel.objektVon("protokoll", protokollId);
  if (objektId === undefined) return res.status(404).json({ success: false, message: "Nicht gefunden." });
  if (!zugriffModel.sichtbareObjekte(user).includes(objektId)) return res.status(403).json({ success: false, message: "Dafür haben Sie keinen Zugriff." });
  const result = erinnerungModel.erinnere({ terminId, protokollId }, objektId, user);
  res.status(result.success ? 200 : 400).json(result);
});

export default router;
