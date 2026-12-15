"use strict";

import * as db from "./database.js";
import { einheitPfad, objektPfad } from "./adresseModel.js";
import { objekteUnter, ziele } from "./zugriffModel.js";
import { altersklassen, bereichGruende, ENTSCHEIDUNG_TAGE, gewerkMatrix, monatsbilanz, monateUnter, objektStand, puenktlichkeit, quoteHeute, ueberblick, ueberfaellig, VERGABE_MONATE, verlauf } from "../controller/lib/kennzahlen.js";
import { brauchtFreigabe, istAbgeschlossen } from "../controller/lib/mangelStatus.js";
import { heuteIso, istVergeben, plusMonate, plusTage, tageZwischen } from "../controller/lib/plan.js";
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
    const eigene = termine.filter((t) => t.objekt_id === o.id);
    const u = ueberblick(eigene);
    const z = zaehler.get(o.id);
    return {
      id: o.id,
      einheitId: o.einheit_id,
      name: o.name,
      slug: o.slug,
      pfad: objektPfad(o, einheiten),
      objektleitungId: o.objektleitung_id,
      objektleitung: o.objektleitung_name,
      ...u,
      // Nachweisquote der letzten 12 Monatsenden für die Sparkline der Objekttabelle
      verlauf: verlauf(eigene, 12).map((p) => p.quote),
      prueffaelle: z.prueffaelle,
      sicherheitsmaengel: z.sicherheitsmaengel,
      stand: objektStand({ ...u, ohnePlan: eigene.length === 0, prueffaelle: z.prueffaelle }, ziele(o.einheit_id, einheiten).eingreifenUnter),
    };
  });
}

const zaehleStand = (objekte) => ({
  ohne_plan: objekte.filter((o) => o.stand === "ohne_plan").length,
  eingreifen: objekte.filter((o) => o.stand === "eingreifen").length,
  beobachten: objekte.filter((o) => o.stand === "beobachten").length,
  im_plan: objekte.filter((o) => o.stand === "im_plan").length,
  gesamt: objekte.length,
});

// filter (Gewerk, Leistung) gilt für die Kennzahlen der Ebene. Stand der Objekte und Bereiche bleibt ungefiltert,
// denn er entscheidet über das Eingreifen und hängt nicht an einem Gewerk.
// Entscheidungen eines Bereichs in Zahlen: wie viele, welcher Art, wie lange schon, welche Summe wartet auf Freigabe.
// lange = Freigaben und Prüffälle, die länger als ENTSCHEIDUNG_TAGE offen liegen (SV-Prüfungen zählen über ihr Alter).
export function entscheidungenSumme(faelle) {
  const wartet = (f) => (f.art === "freigabe" ? f.wartetTage : f.art === "prueffall" ? f.tage : null);
  const freigaben = faelle.filter((f) => f.art === "freigabe");
  const tage = faelle.map(wartet).filter((t) => t !== null);
  return {
    gesamt: faelle.length,
    offen: faelle.filter((f) => f.offen).length,
    sv: faelle.filter((f) => f.art === "sv").length,
    freigaben: freigaben.length,
    freigabeSumme: freigaben.reduce((s, f) => s + (f.betrag || 0), 0),
    prueffaelle: faelle.filter((f) => f.art === "prueffall").length,
    lange: tage.filter((t) => t > ENTSCHEIDUNG_TAGE).length,
    aeltesterTage: tage.length ? Math.max(...tage) : null,
  };
}

export function cockpit(einheit, objektIds, filter = {}) {
  const einheiten = db.getAlleEinheiten();
  const termine = db.getAlleTermine(objektIds);
  const objekte = objektZeilen(objektIds, termine, einheiten);
  const leitungen = db.getBereichsleitungen();
  const faelle = entscheidungen(objektIds);

  const bereiche = einheiten
    .filter((e) => e.parent_id === einheit.id && e.typ === "bereich")
    .map((b) => {
      const eigene = objekte.filter((o) => o.einheitId === b.id);
      const ids = eigene.map((o) => o.id);
      const bTermine = termine.filter((t) => ids.includes(t.objekt_id));
      const bZiele = ziele(b.id, einheiten);
      const u = ueberblick(bTermine);
      const unter = monateUnter(bTermine, bZiele, 6);
      const leitung = leitungen.find((l) => l.einheit_id === b.id) || null;
      const summe = entscheidungenSumme(faelle.filter((f) => f.bereichId === b.id));
      const zustaendigkeit = {
        ohneBereichsleitung: !leitung,
        ohneObjektleitung: eigene.filter((o) => !o.objektleitungId).length,
        ohnePlan: eigene.filter((o) => o.stand === "ohne_plan").length,
      };
      return {
        id: b.id,
        name: b.name,
        slug: b.slug,
        pfad: einheitPfad(b.id, einheiten),
        bereichsleitung: leitung?.name ?? null,
        ziele: bZiele,
        ...u,
        verlauf: verlauf(bTermine, 12).map((p) => p.quote),
        unter,
        stand: zaehleStand(eigene),
        sicherheitsmaengel: eigene.reduce((s, o) => s + o.sicherheitsmaengel, 0),
        entscheidungen: summe,
        zustaendigkeit,
        gruende: bereichGruende(
          { quote: u.quote, unterZiel: unter.unterZiel, svUeber90: u.svAlter.ueber90, entscheidungenLange: summe.lange, ...zustaendigkeit },
          bZiele.eingreifenUnter,
        ),
      };
    });

  return {
    einheit: { id: einheit.id, typ: einheit.typ, name: einheit.name, pfad: einheitPfad(einheit.id, einheiten) },
    ziele: ziele(einheit.id, einheiten),
    kennzahlen: {
      ...ueberblick(filtere(termine, filter)),
      stand: zaehleStand(objekte),
      svBereiche: bereiche.filter((b) => b.svUeberfaellig > 0).length,
      sicherheitsmaengel: objekte.reduce((s, o) => s + o.sicherheitsmaengel, 0),
      bereicheAufmerksamkeit: bereiche.filter((b) => b.gruende.length > 0).length,
      zustaendigkeit: {
        ohneBereichsleitung: bereiche.filter((b) => b.zustaendigkeit.ohneBereichsleitung).length,
        ohneObjektleitung: objekte.filter((o) => !o.objektleitungId).length,
        ohnePlan: objekte.filter((o) => o.stand === "ohne_plan").length,
      },
      entscheidungen: entscheidungenSumme(faelle),
    },
    gewerke: gewerkeAus(termine),
    bereiche,
    objekte,
  };
}

// Ein Objekt für die Leitung: Kennzahlen, Verlauf, Gewerke und die hochgestuften Fälle. Einzelne Anlagen, Termine und
// Berichte bleiben bei der Objektleitung.
export function objektblatt(objektId) {
  const heute = heuteIso();
  const bis = plusMonate(heute, VERGABE_MONATE);
  const einheiten = db.getAlleEinheiten();
  const objekt = db.getObjektById(objektId);
  const termine = db.getAlleTermine([objektId]);
  const offen = termine.filter((t) => t.status === "offen");
  const [zeile] = objektZeilen([objektId], termine, einheiten);
  const anstehend = offen.filter((t) => t.faellig_am >= heute && t.faellig_am <= bis);
  const maengel = db.getMaengel({ objektId }).filter((m) => !istAbgeschlossen(m.status));
  return {
    objekt: {
      ...zeile,
      adresse: objekt.adresse,
      auftraggeber: objekt.auftraggeber,
      objektleitungEmail: db.getAlleBenutzer().find((b) => b.id === objekt.objektleitung_id)?.email ?? null,
      anlagen: db.getAnlagenByObjekt(objektId).length,
      maengelOffen: maengel.length,
    },
    ziele: ziele(objekt.einheit_id, einheiten),
    verlauf: [{ id: objekt.id, name: objekt.name, punkte: verlauf(termine, 12) }],
    bilanz: monatsbilanz(termine, 12),
    gewerke: [...new Set(termine.map((t) => t.gewerk || "ohne Gewerk"))].sort((a, b) => a.localeCompare(b, "de")).map((gewerk) => {
      const im = (liste) => liste.filter((t) => (t.gewerk || "ohne Gewerk") === gewerk);
      return {
        gewerk,
        ueberfaellig: im(ueberfaellig(offen, heute)).length,
        anstehend: im(anstehend).length,
        nichtBeauftragt: im(anstehend).filter((t) => !istVergeben(t)).length,
        firmen: [...new Set(im(offen).map((t) => t.nachunternehmer_firma || (istVergeben(t) ? "eigene Teams" : null)).filter(Boolean))].sort(),
      };
    }),
    faelle: entscheidungen([objektId]),
  };
}

// Kennzahlen eines Objekts für die Übersicht der Objektleitung: dieselben Werte wie im Objektblatt der Leitung,
// gefiltert nach Gewerk und Leistung, dazu die Bilanz der letzten 12 Fälligkeitsmonate
export function objektKennzahlen(objektId, filter = {}) {
  const objekt = db.getObjektById(objektId);
  const termine = db.getAlleTermine([objektId]);
  const gefiltert = filtere(termine, filter);
  return {
    ziele: ziele(objekt.einheit_id),
    kennzahlen: ueberblick(gefiltert),
    bilanz: monatsbilanz(gefiltert, 12),
    gewerke: gewerkeAus(termine),
  };
}

// Nachweisquote je Monatsende: beim Bereich eine Reihe, bei der Niederlassung eine je Bereich und dazu die
// Niederlassung gesamt (bei zehn Bereichen ist sie die Linie im Vordergrund). Dazu die Bilanz je Fälligkeitsmonat und
// die überfälligen Termine je Objekt nach Altersklassen, mit denselben Filtern.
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
  const jeTermine = (eigene) => ({
    anzahl: eigene.length,
    sv: eigene.filter((t) => t.art === "sv_pruefung").length,
    alter: altersklassen(eigene),
  });
  return {
    // Überfällige Termine je Bereich nach Alter (nur Niederlassung)
    ueberfaelligJeBereich: bereiche
      .map((b) => {
        const ids = objekteUnter(b.id);
        return { id: b.id, name: b.name, slug: b.slug, pfad: einheitPfad(b.id, einheiten), ...jeTermine(rot.filter((t) => ids.includes(t.objekt_id))) };
      })
      .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, "de")),
    reihen,
    gesamt: bereiche.length ? reihe(einheit.name, einheit.id, termine) : null,
    bilanz: monatsbilanz(termine, monate),
    ueberfaelligJeObjekt: db
      .getAlleObjekte(objektIds)
      .map((o) => {
        const eigene = rot.filter((t) => t.objekt_id === o.id);
        return {
          id: o.id,
          name: o.name,
          slug: o.slug,
          pfad: objektPfad(o, einheiten),
          objektleitung: o.objektleitung_name,
          anzahl: eigene.length,
          sv: eigene.filter((t) => t.art === "sv_pruefung").length,
          alter: altersklassen(eigene),
        };
      })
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
      ? bereiche.map((b) => ({ id: b.id, name: b.name, bereich: b.slug, pfad: einheitPfad(b.id, einheiten) }))
      : objekte.map((o) => ({ id: o.id, name: o.name, slug: o.slug, pfad: objektPfad(o, einheiten) })),
    zeilen: gewerkMatrix(db.getAlleTermine(objektIds), bereiche.length ? (t) => bereichVon.get(t.objekt_id) : (t) => t.objekt_id, metrik),
  };
}

export function nachunternehmerFuer(objektIds, filter) {
  const termine = db.getAlleTermine(objektIds);
  const bereichVon = new Map(db.getAlleObjekte(objektIds).map((o) => [o.id, o.einheit_id]));
  const statistik = new Map(db.getPortalStatistik(objektIds).map((s) => [s.firma, s]));
  return {
    gewerke: gewerkeAus(termine),
    firmen: puenktlichkeit(filtere(termine, filter), undefined, (t) => bereichVon.get(t.objekt_id)).map((f) => {
      const s = statistik.get(f.firma);
      return { ...f, berichte: s?.berichte || 0, luecken: s?.geprueft ? Math.round((s.mit_luecken / s.geprueft) * 100) : null };
    }),
  };
}

// Wer macht was wo: jede Leistung mit Firma und Ansprechpartner (US08). Auch intern vergebene und noch offene, sonst
// fände man die Lüftungsanlage nicht, die das eigene Team wartet.
export function werMachtWas(objektIds) {
  const einheiten = db.getAlleEinheiten();
  const objekte = new Map(db.getAlleObjekte(objektIds).map((o) => [o.id, o]));
  const kontakte = new Map(db.getAlleNachunternehmer().map((n) => [n.id, n]));
  return [...objekte.values()].flatMap((o) => {
    const standorte = new Map(db.getAnlagenByObjekt(o.id).map((a) => [a.id, a.standort]));
    return db
      .getPositionenByObjekt(o.id)
      .map((p) => {
        const n = kontakte.get(p.nachunternehmer_id);
        return {
          id: p.id,
          objekt: o.name,
          objektId: o.id,
          objektPfad: objektPfad(o, einheiten),
          bereich: o.bereich_name,
          pfad: `${objektPfad(o, einheiten)}/anlagen/${p.anlage_slug}`,
          anlage: p.anlage,
          art: p.art,
          leistung: p.leistung,
          gewerk: p.gewerk || "ohne Gewerk",
          standort: standorte.get(p.anlage_id) || null,
          verantwortung: p.verantwortung,
          kostenstelle: p.kostenstelle,
          firma: n?.firma ?? null,
          ansprechpartner: n?.ansprechpartner ?? null,
          telefon: n?.telefon ?? null,
          email: n?.email ?? null,
        };
      });
  });
}

// Hochgestufte Fälle für die Bereichsleitung. Regeln: SV-Prüfung überfällig, Angebot über der Freigabegrenze,
// Prüffall länger offen als erlaubt. adresse führt zu einer Seite der Leitung: zum Mangel bzw. zum Objektblatt.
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
    return { objektId, bereichId: o.einheit_id, objektPfad: o.pfad, objekt: o.name, objektleitung: o.objektleitung_name };
  };
  // Seit wann ein Angebot auf Freigabe wartet: letzter Wechsel auf die Stufe „freigabe“
  const freigabeSeit = (m) => (db.getMangelHistorie(m.id).find((h) => h.status === "freigabe")?.am || m.erstellt_am).slice(0, 10);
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
        adresse: `${objekte.get(t.objekt_id).pfad}/uebersicht`,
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
      wartetTage: tageZwischen(freigabeSeit(m), heute),
      adresse: `${einheitPfad(objekte.get(m.objekt_id).einheit_id, einheiten)}/maengel/freigabe/${m.nummer}`,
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
        adresse: `${objekte.get(p.objekt_id).pfad}/uebersicht`,
        erinnertAm: erinnert("protokoll_id", p.id),
      }),
    );

  return [...freigaben, ...sv.sort((a, b) => b.tage - a.tage), ...prueffaelle.sort((a, b) => b.tage - a.tage)];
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
