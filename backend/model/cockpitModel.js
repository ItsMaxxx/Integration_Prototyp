"use strict";

import * as db from "./database.js";
import { einheitPfad, objektPfad } from "./adresseModel.js";
import { objekteUnter, ziele } from "./zugriffModel.js";
import { gewerkMatrix, objektStand, puenktlichkeit, quoteHeute, ueberblick, ueberfaellig, verlauf } from "../controller/lib/kennzahlen.js";
import { brauchtFreigabe } from "../controller/lib/mangelStatus.js";
import { heuteIso, plusTage, tageZwischen } from "../controller/lib/plan.js";
import { slugify } from "../controller/lib/slug.js";

// Cockpits der Niederlassungs- und Bereichsleitung. Die Ebene darüber sieht Summen, Verläufe und Ausreißer;
// einzelne Termine erscheinen nur, wenn eine Regel sie hochstuft (siehe entscheidungen()).

// Nach einer Erinnerung gilt ein Fall so lange als bearbeitet, danach steht er wieder offen
const ERINNERUNG_GILT_TAGE = 7;

// Filter aus der Adresse: gewerk als Slug (z. B. brandschutz), leistung = sv | wartung
export function filtere(termine, { gewerk, leistung } = {}) {
  return termine.filter(
    (t) =>
      (!gewerk || slugify(t.gewerk || "ohne Gewerk") === gewerk) &&
      (!leistung || (leistung === "sv" ? t.art === "sv_pruefung" : t.art === leistung)),
  );
}

const gewerkeAus = (termine) =>
  [...new Set(termine.map((t) => t.gewerk || "ohne Gewerk"))].sort().map((name) => ({ slug: slugify(name), name }));

function objektZeilen(objektIds, termine, einheiten) {
  const zaehler = new Map(db.getZaehlerJeObjekt(objektIds).map((z) => [z.objekt_id, z]));
  return db.getAlleObjekte(objektIds).map((o) => {
    const u = ueberblick(termine.filter((t) => t.objekt_id === o.id));
    const z = zaehler.get(o.id);
    return {
      id: o.id,
      einheitId: o.einheit_id,
      name: o.name,
      pfad: objektPfad(o, einheiten),
      objektleitung: o.objektleitung_name,
      ...u,
      prueffaelle: z.prueffaelle,
      sicherheitsmaengel: z.sicherheitsmaengel,
      stand: objektStand({ ...u, prueffaelle: z.prueffaelle }, ziele(o.einheit_id, einheiten).eingreifenUnter),
    };
  });
}

const zaehleStand = (objekte) => ({
  eingreifen: objekte.filter((o) => o.stand === "eingreifen").length,
  beobachten: objekte.filter((o) => o.stand === "beobachten").length,
  im_plan: objekte.filter((o) => o.stand === "im_plan").length,
  gesamt: objekte.length,
});

export function cockpit(einheit, objektIds) {
  const einheiten = db.getAlleEinheiten();
  const termine = db.getAlleTermine(objektIds);
  const objekte = objektZeilen(objektIds, termine, einheiten);

  const bereiche = einheiten
    .filter((e) => e.parent_id === einheit.id && e.typ === "bereich")
    .map((b) => {
      const eigene = objekte.filter((o) => o.einheitId === b.id);
      const ids = eigene.map((o) => o.id);
      return {
        id: b.id,
        name: b.name,
        pfad: einheitPfad(b.id, einheiten),
        ...ueberblick(termine.filter((t) => ids.includes(t.objekt_id))),
        stand: zaehleStand(eigene),
      };
    });

  return {
    einheit: { id: einheit.id, typ: einheit.typ, name: einheit.name, pfad: einheitPfad(einheit.id, einheiten) },
    ziele: ziele(einheit.id, einheiten),
    kennzahlen: {
      ...ueberblick(termine),
      stand: zaehleStand(objekte),
      svBereiche: bereiche.filter((b) => b.svUeberfaellig > 0).length,
      sicherheitsmaengel: objekte.reduce((s, o) => s + o.sicherheitsmaengel, 0),
    },
    gewerke: gewerkeAus(termine),
    bereiche,
    objekte,
  };
}

// Nachweisquote je Monatsende: beim Bereich eine Reihe, bei der Niederlassung eine je Bereich.
// Dazu die überfälligen Termine je Objekt mit denselben Filtern.
export function verlaufFuer(einheit, objektIds, { monate = 12, ...filter } = {}) {
  const einheiten = db.getAlleEinheiten();
  const termine = filtere(db.getAlleTermine(objektIds), filter);
  const bereiche = einheiten.filter((e) => e.parent_id === einheit.id && e.typ === "bereich");
  const reihe = (name, id, eigene) => ({ id, name, punkte: verlauf(eigene, monate) });
  const reihen = bereiche.length
    ? bereiche.map((b) => {
        const ids = objekteUnter(b.id);
        return reihe(b.name, b.id, termine.filter((t) => ids.includes(t.objekt_id)));
      })
    : [reihe(einheit.name, einheit.id, termine)];
  const rot = ueberfaellig(termine);
  return {
    reihen,
    ueberfaelligJeObjekt: db
      .getAlleObjekte(objektIds)
      .map((o) => ({ id: o.id, name: o.name, pfad: objektPfad(o, einheiten), anzahl: rot.filter((t) => t.objekt_id === o.id).length }))
      .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name)),
  };
}

// Gewerk × Bereich (Niederlassung) bzw. Gewerk × Objekt (Bereich)
export function gewerkeFuer(einheit, objektIds, metrik) {
  const einheiten = db.getAlleEinheiten();
  const objekte = db.getAlleObjekte(objektIds);
  const bereiche = einheiten.filter((e) => e.parent_id === einheit.id && e.typ === "bereich");
  const bereichVon = new Map(objekte.map((o) => [o.id, o.einheit_id]));
  return {
    spalten: bereiche.length
      ? bereiche.map((b) => ({ id: b.id, name: b.name, pfad: einheitPfad(b.id, einheiten) }))
      : objekte.map((o) => ({ id: o.id, name: o.name, pfad: objektPfad(o, einheiten) })),
    zeilen: gewerkMatrix(db.getAlleTermine(objektIds), bereiche.length ? (t) => bereichVon.get(t.objekt_id) : (t) => t.objekt_id, metrik),
  };
}

export function nachunternehmerFuer(objektIds, filter) {
  const termine = db.getAlleTermine(objektIds);
  const statistik = new Map(db.getPortalStatistik(objektIds).map((s) => [s.firma, s]));
  return {
    gewerke: gewerkeAus(termine),
    firmen: puenktlichkeit(filtere(termine, filter)).map((f) => {
      const s = statistik.get(f.firma);
      return { ...f, berichte: s?.berichte || 0, luecken: s?.geprueft ? Math.round((s.mit_luecken / s.geprueft) * 100) : null };
    }),
  };
}

// Wer macht was wo: jede extern vergebene Leistung mit Firma und Ansprechpartner (US08)
export function werMachtWas(objektIds) {
  const einheiten = db.getAlleEinheiten();
  const objekte = new Map(db.getAlleObjekte(objektIds).map((o) => [o.id, o]));
  const kontakte = new Map(db.getAlleNachunternehmer().map((n) => [n.id, n]));
  return [...objekte.values()].flatMap((o) =>
    db
      .getPositionenByObjekt(o.id)
      .filter((p) => p.nachunternehmer_id)
      .map((p) => {
        const n = kontakte.get(p.nachunternehmer_id);
        return {
          id: p.id,
          objekt: o.name,
          bereich: o.bereich_name,
          pfad: `${objektPfad(o, einheiten)}/anlagen/${p.anlage_slug}`,
          portalToken: o.portal_token,
          anlage: p.anlage,
          art: p.art,
          leistung: p.leistung,
          firma: n.firma,
          ansprechpartner: n.ansprechpartner,
          telefon: n.telefon,
          email: n.email,
        };
      }),
  );
}

// Hochgestufte Fälle für die Bereichsleitung. Regeln: SV-Prüfung überfällig, Angebot über der Freigabegrenze,
// Prüffall länger offen als erlaubt. Jeder Fall trägt seine Adresse.
export function entscheidungen(objektIds) {
  const heute = heuteIso();
  const einheiten = db.getAlleEinheiten();
  const objekte = new Map(
    db.getAlleObjekte(objektIds).map((o) => [o.id, { ...o, pfad: objektPfad(o, einheiten), ziele: ziele(o.einheit_id, einheiten) }]),
  );
  const erinnerungen = db.getErinnerungenLeitung(objektIds);
  const erinnert = (feld, id) => erinnerungen.find((e) => e[feld] === id)?.gesendet_am || null;
  const basis = (objektId) => {
    const o = objekte.get(objektId);
    return { objekt: o.name, objektleitung: o.objektleitung_name };
  };
  const mitStand = (fall) => ({
    ...fall,
    offen: !fall.erinnertAm || fall.erinnertAm.slice(0, 10) <= plusTage(heute, -ERINNERUNG_GILT_TAGE),
  });

  const sv = ueberfaellig(db.getAlleTermine(objektIds), heute)
    .filter((t) => t.art === "sv_pruefung")
    .map((t) =>
      mitStand({
        schluessel: `sv-${t.id}`,
        art: "sv",
        terminId: t.id,
        ...basis(t.objekt_id),
        anlage: t.anlage,
        firma: t.nachunternehmer_firma,
        tage: tageZwischen(t.faellig_am, heute),
        adresse: `${objekte.get(t.objekt_id).pfad}/anlagen/${t.anlage_slug}`,
        erinnertAm: erinnert("termin_id", t.id),
      }),
    );

  const freigaben = db
    .getMaengel({ objektIds })
    .filter((m) => brauchtFreigabe(m, objekte.get(m.objekt_id).ziele.freigabeGrenzeEur))
    .map((m) => ({
      schluessel: `freigabe-${m.id}`,
      art: "freigabe",
      mangelId: m.id,
      ...basis(m.objekt_id),
      anlage: m.anlage,
      titel: m.beschreibung,
      betrag: m.angebot_eur,
      grenze: objekte.get(m.objekt_id).ziele.freigabeGrenzeEur,
      adresse: `${objekte.get(m.objekt_id).pfad}/maengel/freigabe/${m.nummer}`,
      offen: true,
    }));

  const prueffaelle = db
    .getProtokolle({ objektIds, zuordnung: "pruefen" })
    .map((p) => ({ p, tage: tageZwischen(p.eingegangen_am, heute) }))
    .filter(({ p, tage }) => tage > objekte.get(p.objekt_id).ziele.prueffallTage)
    .map(({ p, tage }) =>
      mitStand({
        schluessel: `prueffall-${p.id}`,
        art: "prueffall",
        protokollId: p.id,
        ...basis(p.objekt_id),
        titel: p.dateiname,
        tage,
        adresse: `${objekte.get(p.objekt_id).pfad}/nachweise/prueffaelle/${p.nummer}`,
        erinnertAm: erinnert("protokoll_id", p.id),
      }),
    );

  return [...freigaben, ...sv.sort((a, b) => b.tage - a.tage), ...prueffaelle.sort((a, b) => b.tage - a.tage)];
}

// Leitung erinnert die Objektleitung an einen Termin oder Prüffall. Sie sieht den Hinweis in ihrer Übersicht.
export function erinnere({ terminId, protokollId }, objektId, vonId) {
  const objekt = db.getObjektById(objektId);
  const erledigt = terminId ? db.getTerminById(terminId).status !== "offen" : db.getProtokollById(protokollId).zuordnung !== "pruefen";
  if (erledigt) return { success: false, message: "Der Fall ist schon erledigt." };
  if (!objekt.objektleitung_id) return { success: false, message: `${objekt.name} hat noch keine Objektleitung.` };
  db.insertErinnerung({ art: "leitung", empfaengerId: objekt.objektleitung_id, vonId, terminId, protokollId });
  return { success: true, message: `Erinnerung an ${objekt.objektleitung_name} gesendet.` };
}

// Einheiten-Baum mit Quote und Stand je Knoten (nur sichtbare Einheiten)
export function baum(sichtbar) {
  const einheiten = db.getAlleEinheiten();
  return einheiten
    .filter((e) => sichtbar.includes(e.id))
    .map((e) => {
      const ids = objekteUnter(e.id);
      return { id: e.id, parentId: e.parent_id, typ: e.typ, name: e.name, pfad: einheitPfad(e.id, einheiten), objekte: ids.length, quote: quoteHeute(db.getAlleTermine(ids)) };
    });
}
