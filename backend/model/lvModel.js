"use strict";

import path from "path";
import { styleText } from "node:util";
import * as db from "./database.js";
import { erzeugeTermine } from "./planModel.js";
import { extrahiereText, leseTabelle } from "../controller/lib/textExtract.js";
import { parseTabelle, parseText, vervollstaendige, gruppiereAnlagen } from "../controller/lib/lvParser.js";
import { ordneAnlagenZu } from "./anlageModel.js";
import * as claude from "../controller/lib/claude.js";
import { darfZuweisen } from "./nachunternehmerModel.js";

// Mehr Leistungen hat kein LV eines Objekts; die Grenze verhindert, dass eine Anfrage den Server minutenlang belegt
const MAX_POSITIONEN = 500;

// Schritt 1: LV einlesen und Positionen vorschlagen (noch nichts übernehmen)
export async function analysiere(objektId, datei) {
  try {
    if (!db.getObjektById(objektId)) return { success: false, message: "Objekt nicht gefunden." };

    const ext = path.extname(datei.path).toLowerCase();
    let positionen = [];
    let methode = "regel";

    // Tabellen sind strukturiert genug für die Regeln – Claude nur bei Fließtext/PDF
    const tabelle = await leseTabelle(datei.path);
    if (tabelle) positionen = parseTabelle(tabelle);

    if (positionen.length === 0) {
      const text = ext === ".xlsx" ? tabelle.map((z) => z.join(" ")).join("\n") : await extrahiereText(datei.path);
      const vonClaude = await claude.extrahiereLv({ dateipfad: datei.path, text });
      if (vonClaude && vonClaude.length > 0) {
        methode = "claude";
        positionen = vonClaude.map((p) =>
          vervollstaendige({
            posNr: p.pos_nr,
            anlage: p.anlage,
            gewerk: p.gewerk,
            leistung: p.leistung,
            norm: p.norm,
            zyklusMonate: p.zyklus_monate,
            preis: p.preis,
            verantwortung: p.verantwortung,
          }),
        );
      } else {
        positionen = parseText(text);
      }
    }

    if (positionen.length === 0) {
      return {
        success: false,
        message: "Keine Wartungspositionen erkannt. Erwartet werden Spalten wie Pos., Anlage, Leistung, Norm, Zyklus.",
      };
    }

    const lvDokumentId = db.insertLvDokument({
      objektId,
      dateiname: datei.originalname,
      pfad: datei.path,
      methode,
    });
    console.log(styleText("blue", `LV ${datei.originalname}: ${positionen.length} Positionen erkannt (${methode}).`));
    // Vorschlag, welche Positionen eine Anlage bilden (Index in `positionen`); die Vorschau kann ihn anzeigen
    return { success: true, lvDokumentId, methode, positionen, anlagen: gruppiereAnlagen(positionen) };
  } catch (err) {
    console.error(styleText("red", "Fehler in lvModel.analysiere: " + err.message));
    return { success: false, message: "Das LV konnte nicht gelesen werden: " + err.message };
  }
}

// Schritt 2: geprüfte Positionen übernehmen und Jahresplan erzeugen.
// objektIds: Sicht der Person; Firmen werden nur zugewiesen, wenn sie darin vorkommen (nachunternehmerModel.darfZuweisen).
export function uebernehmen(objektId, lvDokumentId, positionen, objektIds = [objektId]) {
  try {
    const objekt = db.getObjektById(objektId);
    if (!objekt) return { success: false, message: "Objekt nicht gefunden." };
    if (!Array.isArray(positionen) || positionen.length === 0) {
      return { success: false, message: "Keine Positionen zum Übernehmen." };
    }
    if (positionen.length > MAX_POSITIONEN) return { success: false, message: `Höchstens ${MAX_POSITIONEN} Leistungen auf einmal.` };
    if (positionen.some((p) => !p || typeof p !== "object")) return { success: false, message: "Die Leistungen sind unvollständig." };
    if (lvDokumentId && !db.getLvDokumenteByObjekt(objektId).some((d) => d.id === lvDokumentId)) {
      return { success: false, message: "Dieses LV gehört nicht zu diesem Objekt." };
    }
    if (positionen.some((p) => p.nachunternehmerId && !darfZuweisen(p.nachunternehmerId, objektIds))) {
      return { success: false, message: "Eine gewählte Firma arbeitet nicht in Ihren Objekten." };
    }

    let versatz = db.getPositionenByObjekt(objektId).length;
    const anlagenVorher = db.getAnlagenByObjekt(objektId).length;
    let anzahlPositionen = 0;
    let anzahlTermine = 0;
    db.transaction(() => {
      const vollstaendig = positionen
        .map((roh) => ({ roh, p: vervollstaendige(roh) }))
        .filter(({ p }) => p.anlage || p.anlageId);
      // Positionen mit gleichem Anlagennamen werden eine Anlage (z. B. Aufzug: Wartung + Hauptprüfung)
      const anlageIds = ordneAnlagenZu(objektId, vollstaendig.map(({ p }) => p));
      vollstaendig.forEach(({ roh, p }, i) => {
        const positionId = db.insertPosition({
          ...p,
          objektId,
          anlageId: anlageIds[i],
          lvDokumentId: lvDokumentId || null,
          letzteDurchfuehrungAm: gueltigesDatum(roh.letzteDurchfuehrungAm),
          kostenstelle: String(roh.kostenstelle || "").trim().slice(0, 60) || null,
          nachunternehmerId: Number(roh.nachunternehmerId) || null,
        });
        anzahlPositionen++;
        anzahlTermine += erzeugeTermine(
          positionId,
          objekt.plan_start,
          p.zyklusMonate,
          versatz++,
          gueltigesDatum(roh.letzteDurchfuehrungAm),
        ).length;
      });
    });
    const neueAnlagen = db.getAnlagenByObjekt(objektId).length - anlagenVorher;
    return {
      success: true,
      message:
        `${anzahl(anzahlPositionen, "Leistung", "Leistungen")}, ${anzahl(neueAnlagen, "neue Anlage", "neue Anlagen")} ` +
        `und ${anzahl(anzahlTermine, "Termin", "Termine")} angelegt.`,
    };
  } catch (err) {
    console.error(styleText("red", "Fehler in lvModel.uebernehmen: " + err.message));
    return { success: false, message: "Positionen konnten nicht übernommen werden." };
  }
}

const anzahl = (n, eins, mehrere) => `${n} ${n === 1 ? eins : mehrere}`;

// Nur echte Kalendertage im Format JJJJ-MM-TT (kein 2026-02-31)
function gueltigesDatum(wert) {
  if (typeof wert !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(wert)) return null;
  return new Date(`${wert}T00:00:00Z`).toISOString().slice(0, 10) === wert ? wert : null;
}
