"use strict";

import * as zugriffModel from "../../model/zugriffModel.js";
import * as db from "../../model/database.js";

// Beide Middlewares laufen nach requireAuth.

const KEIN_ZUGRIFF = { success: false, message: "Dafür haben Sie keinen Zugriff." };

// Für Adressen mit einer ID: /api/objekte/:id, /api/anlagen/:id usw.
// typ: objekt | anlage | position | protokoll | mangel. 404 = gibt es nicht, 403 = gehört nicht zur eigenen Sicht.
export function requireZugriff(typ, parameter = "id") {
  return (req, res, next) => {
    const objektId = zugriffModel.objektVon(typ, Number(req.params[parameter]));
    if (objektId === undefined) return res.status(404).json({ success: false, message: "Nicht gefunden." });
    if (!zugriffModel.sichtbareObjekte(req.session.user).includes(objektId)) return res.status(403).json(KEIN_ZUGRIFF);
    next();
  };
}

// Arbeit im Objekt (hochladen, zuordnen, vergeben, Mängel bearbeiten) macht nur die Objektleitung.
// Die Leitung sieht zu, erinnert und gibt frei.
export function requireObjektleitung(req, res, next) {
  if (req.session.user.rolle !== "objektleitung") return res.status(403).json({ success: false, message: "Das macht die Objektleitung. Sie können ansehen, erinnern und freigeben." });
  next();
}

// Nur Bereichs- und Niederlassungsleitung
export function requireLeitung(req, res, next) {
  if (!zugriffModel.istLeitung(req.session.user)) return res.status(403).json(KEIN_ZUGRIFF);
  next();
}

// Was die Leitung im Tagesgeschäft tut (Objekte anlegen und zuweisen, freigeben, erinnern), macht die Bereichsleitung.
// Die Niederlassung sieht Summen und setzt Ziele, sie greift nicht in einzelne Objekte ein.
export function requireBereichsleitung(req, res, next) {
  if (!["bereichsleitung", "admin"].includes(req.session.user.rolle)) {
    return res.status(403).json({ success: false, message: "Das macht die Bereichsleitung. Die Niederlassung sieht Summen und setzt Ziele." });
  }
  next();
}

// Firmen anlegen, ändern und löschen: Objekt- und Bereichsleitung, nicht die Niederlassung
export function requireNichtNiederlassung(req, res, next) {
  if (req.session.user.rolle === "niederlassungsleitung") {
    return res.status(403).json({ success: false, message: "Die Niederlassung sieht Summen und setzt Ziele. Firmen pflegen Objekt- und Bereichsleitung." });
  }
  next();
}

// Für Listen: setzt req.objektIds auf die sichtbaren Objekte, eingeschränkt durch ?objektId= oder ?einheitId=
export function mitSicht(req, res, next) {
  const sichtbar = zugriffModel.sichtbareObjekte(req.session.user);
  const objektId = Number(req.query.objektId) || null;
  const einheitId = Number(req.query.einheitId) || null;
  if (objektId) {
    if (!db.getObjektById(objektId)) return res.status(404).json({ success: false, message: "Objekt nicht gefunden." });
    if (!sichtbar.includes(objektId)) return res.status(403).json(KEIN_ZUGRIFF);
    req.objektIds = [objektId];
  } else if (einheitId) {
    if (!zugriffModel.sichtbareEinheiten(req.session.user).includes(einheitId)) return res.status(403).json(KEIN_ZUGRIFF);
    req.objektIds = zugriffModel.objekteUnter(einheitId).filter((id) => sichtbar.includes(id));
  } else {
    req.objektIds = sichtbar;
  }
  next();
}

// Nur für Cockpits und Ziele: ?einheitId= bzw. :id muss zur eigenen Ebene oder darunter gehören
export function requireEinheit(quelle = (req) => req.query.einheitId) {
  return (req, res, next) => {
    const id = Number(quelle(req)) || null;
    const einheit = db.getAlleEinheiten().find((e) => e.id === id);
    if (!einheit) return res.status(404).json({ success: false, message: "Einheit nicht gefunden." });
    if (!zugriffModel.sichtbareEinheiten(req.session.user).includes(id)) return res.status(403).json(KEIN_ZUGRIFF);
    req.einheit = einheit;
    req.objektIds = zugriffModel.objekteUnter(id);
    next();
  };
}
