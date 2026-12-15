"use strict";

import { styleText } from "node:util";
import * as db from "./database.js";
import { extrahiereText } from "../controller/lib/textExtract.js";
import { analysiereText, ordneZu, findeMaengel, AUTO_SCHWELLE } from "../controller/lib/matcher.js";
import { ergaenze, pruefePflichtangaben } from "../controller/lib/pflichtangaben.js";
import * as claude from "../controller/lib/claude.js";
import { heuteIso } from "../controller/lib/plan.js";
import { dateiTyp } from "../controller/lib/dateityp.js";
import { planeFolgetermine } from "./planModel.js";

// Mehr Text braucht kein Bericht; die Grenze hält auch die Auswertung kurz, wenn jemand eine riesige Datei schickt
export const MAX_TEXT = 200_000;
const begrenzt = (text) => String(text || "").slice(0, MAX_TEXT);

// Nachweis-Engine: Protokoll speichern → lesen → zuordnen → ggf. Termin auf "nachgewiesen" setzen.
// nachunternehmerId: bei der Upload-Seite die Firma, deren Zugangscode geprüft wurde.
export async function verarbeite({ objektId, datei, quelle, absender, nachunternehmerId = null }) {
  try {
    if (!db.getObjektById(objektId)) return { success: false, message: "Objekt nicht gefunden." };

    const text = begrenzt(await extrahiereText(datei.path));
    const protokollId = db.insertProtokoll({
      objektId,
      dateiname: datei.originalname,
      pfad: datei.path,
      mimetype: dateiTyp(datei.path),
      text,
      quelle,
      absender,
    });
    if (quelle === "portal" && nachunternehmerId) db.insertPortalEingang(protokollId, nachunternehmerId);

    const offen = db.getOffeneTermineByObjekt(objektId);
    const analyse = analysiereText(text);
    const regel = ordneZu(analyse, offen);

    let ergebnis = { ...regel, durchfuehrungAm: analyse.datum, maengel: findeMaengel(text), methode: "regel" };

    // Claude ergänzt bzw. ersetzt die Regeln, wenn verfügbar (z. B. bei gescannten PDFs ohne Textebene)
    const ki = await claude.analysiereProtokoll({ dateipfad: datei.path, text, kandidaten: offen });
    if (ki) {
      const kiSicher = ki.termin_id !== null && ki.konfidenz >= AUTO_SCHWELLE;
      ergebnis = {
        terminId: ki.termin_id ?? regel.terminId,
        konfidenz: Math.round(ki.konfidenz * 100) / 100,
        zuordnung: kiSicher ? "auto" : "pruefen",
        vorschlaege: regel.vorschlaege,
        durchfuehrungAm: ki.durchfuehrung_am || analyse.datum,
        maengel: ki.maengel,
        methode: "claude",
      };
    }

    // Eine Firma weist über die Upload-Seite nur ihre eigenen Leistungen automatisch nach. Passt ihr Bericht auf eine
    // Leistung, die an eine andere Firma (oder intern) vergeben ist, entscheidet die Objektleitung im Prüffall.
    if (quelle === "portal") {
      const fremd = (terminId) => offen.find((t) => t.id === terminId)?.nachunternehmer_id !== nachunternehmerId;
      ergebnis.vorschlaege = (ergebnis.vorschlaege || []).map((v) => {
        if (!fremd(v.termin_id)) return v;
        const vergeben = offen.find((t) => t.id === v.termin_id)?.nachunternehmer_firma;
        const text = `Leistung ist ${vergeben ? `an ${vergeben}` : "an keine Firma"} vergeben, der Bericht kam von ${absender}`;
        return { ...v, gruende: [...(v.gruende || []), { merkmal: "firma", text, punkte: 0, gegen: true }] };
      });
      if (ergebnis.zuordnung === "auto" && fremd(ergebnis.terminId)) ergebnis.zuordnung = "pruefen";
    }

    db.transaction(() => {
      db.updateProtokollZuordnung(protokollId, {
        terminId: ergebnis.terminId,
        konfidenz: ergebnis.konfidenz,
        zuordnung: ergebnis.zuordnung,
        vorschlaege: JSON.stringify(ergebnis.vorschlaege),
        durchfuehrungAm: ergebnis.durchfuehrungAm,
        methode: ergebnis.methode,
      });
      db.updatePflichtangaben(protokollId, pruefePflichtangaben(text, { datum: ergebnis.durchfuehrungAm, ki }));
      const positionId = ergebnis.terminId ? db.getTerminById(ergebnis.terminId)?.position_id : null;
      if (ergebnis.zuordnung === "auto") {
        db.setTerminNachgewiesen(ergebnis.terminId, protokollId, ergebnis.durchfuehrungAm || heuteIso());
        planeFolgetermine(positionId);
      }
      for (const mangel of ergebnis.maengel) db.insertMangel(protokollId, positionId, mangel);
    });

    console.log(
      styleText(
        ergebnis.zuordnung === "auto" ? "green" : "yellow",
        `Protokoll ${datei.originalname}: ${ergebnis.zuordnung} (Konfidenz ${ergebnis.konfidenz}, ${ergebnis.methode})`,
      ),
    );

    return {
      success: true,
      protokoll: detail(protokollId),
      maengel: ergebnis.maengel,
    };
  } catch (err) {
    console.error(styleText("red", "Fehler in protokollModel.verarbeite: " + err.message));
    return { success: false, message: "Protokoll konnte nicht verarbeitet werden: " + err.message };
  }
}

// Upload-Seite: fehlende Seite zu einem früheren Upload nachreichen. Der Bericht und seine Zuordnung bleiben unverändert.
export async function reicheNach(protokoll, datei) {
  try {
    const text = begrenzt(await extrahiereText(datei.path));
    const neu = pruefePflichtangaben(text, { datum: analysiereText(text).datum });
    const { pflichtangaben } = mitJson(protokoll);
    const ergaenzt = pflichtangaben ? ergaenze(pflichtangaben, neu) : neu;
    db.transaction(() => {
      db.insertAnhang({ protokollId: protokoll.id, dateiname: datei.originalname, pfad: datei.path, mimetype: dateiTyp(datei.path) });
      db.updatePflichtangaben(protokoll.id, ergaenzt);
    });
    return { success: true, pflichtangaben: ergaenzt };
  } catch (err) {
    console.error(styleText("red", "Fehler in protokollModel.reicheNach: " + err.message));
    return { success: false, message: "Die Seite konnte nicht gespeichert werden." };
  }
}

// Human-in-the-Loop: die Objektleitung bestätigt oder korrigiert die Zuordnung.
// terminIds: ein Termin oder mehrere, wenn ein Bericht mehrere Anlagen nachweist („Gilt für beide Anlagen“).
export function bestaetige(protokollId, terminIds) {
  try {
    const protokoll = db.getProtokollById(protokollId);
    if (!protokoll) return { success: false, message: "Protokoll nicht gefunden." };
    const ids = [...new Set([].concat(terminIds).map(Number).filter(Boolean))];
    if (ids.length === 0) return { success: false, message: "Bitte mindestens einen Termin wählen." };

    const termine = ids.map((id) => db.getTerminById(id));
    if (termine.some((t) => !t)) {
      return { success: false, message: "Diesen Termin gibt es nicht mehr. Bitte die Seite neu laden und erneut wählen." };
    }
    if (termine.some((t) => t.objekt_id !== protokoll.objekt_id)) {
      return { success: false, message: "Termin gehört nicht zu diesem Objekt." };
    }
    if (termine.some((t) => t.status === "nachgewiesen" && t.protokoll_id !== protokollId)) {
      return { success: false, message: "Ein gewählter Termin ist bereits durch ein anderes Protokoll nachgewiesen." };
    }

    db.transaction(() => {
      // Bisherige Zuordnungen dieses Berichts zurücknehmen, soweit sie nicht wieder gewählt wurden
      for (const alt of db.getTermineByProtokoll(protokollId)) {
        if (ids.includes(alt.id)) continue;
        db.setTerminOffen(alt.id);
        if (!termine.some((t) => t.position_id === alt.position_id)) planeFolgetermine(alt.position_id, { neuPlanen: false });
      }
      db.updateProtokollZuordnung(protokollId, {
        terminId: ids[0],
        konfidenz: 1,
        zuordnung: "manuell",
        vorschlaege: protokoll.vorschlaege,
      });
      for (const termin of termine) {
        db.setTerminNachgewiesen(termin.id, protokollId, protokoll.durchfuehrung_am || heuteIso());
        planeFolgetermine(termin.position_id);
      }
      db.updateMangelPosition(protokollId, termine[0].position_id);
    });
    const message =
      termine.length === 1
        ? "Zuordnung bestätigt – Termin ist nachgewiesen."
        : `Zuordnung bestätigt – ${termine.length} Termine sind mit diesem Bericht nachgewiesen.`;
    return { success: true, message };
  } catch (err) {
    console.error(styleText("red", "Fehler in protokollModel.bestaetige: " + err.message));
    return { success: false, message: "Zuordnung konnte nicht gespeichert werden." };
  }
}

// Zuordnung zurücknehmen → Protokoll wird wieder ein Prüffall
export function aufheben(protokollId) {
  try {
    const protokoll = db.getProtokollById(protokollId);
    if (!protokoll) return { success: false, message: "Protokoll nicht gefunden." };
    db.transaction(() => {
      for (const termin of db.getTermineByProtokoll(protokollId)) {
        db.setTerminOffen(termin.id);
        planeFolgetermine(termin.position_id, { neuPlanen: false });
      }
      db.updateProtokollZuordnung(protokollId, {
        terminId: null,
        konfidenz: protokoll.konfidenz,
        zuordnung: "pruefen",
        vorschlaege: protokoll.vorschlaege,
      });
    });
    return { success: true, message: "Zuordnung aufgehoben." };
  } catch (err) {
    console.error(styleText("red", "Fehler in protokollModel.aufheben: " + err.message));
    return { success: false, message: "Zuordnung konnte nicht aufgehoben werden." };
  }
}

// Ein Protokoll mit Text (gekürzt) und Vorschlägen samt Gründen, für die Prüffall-Ansicht
export function detail(protokollId) {
  const zeile = db.getProtokolle({}).find((p) => p.id === protokollId);
  if (!zeile) return null;
  const roh = db.getProtokollById(protokollId);
  return {
    ...mitJson(zeile),
    text: String(roh.text || "").slice(0, 4000),
    termine: db.getTermineByProtokoll(protokollId).map((t) => ({ id: t.id, pos_nr: t.pos_nr, anlage: t.anlage, art: t.art, faellig_am: t.faellig_am })),
  };
}

// JSON-Spalten auspacken; unlesbare Werte gelten als leer
export function mitJson(p) {
  const lies = (wert, leer) => {
    try {
      return wert ? JSON.parse(wert) : leer;
    } catch {
      return leer;
    }
  };
  return { ...p, vorschlaege: lies(p.vorschlaege, []), pflichtangaben: lies(p.pflichtangaben, null), anhaenge: lies(p.anhaenge, []) };
}
