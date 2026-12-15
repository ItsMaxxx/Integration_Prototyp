"use strict";

// Prüft einen Bericht auf die Angaben, ohne die ein Nachweis angreifbar ist: Prüfer, Datum, Unterschrift und bei
// Messungen das kalibrierte Messgerät. Es wird nur markiert, nie abgelehnt: Eine Unterschrift als Bild
// im PDF findet die Textsuche nicht, „nicht gefunden“ heißt deshalb nicht „fehlt sicher“.

const PRUEFER = /(?:^|\s)(?:prüfer|pruefer|techniker|monteur|sachverständiger|sachkundiger|geprüft von|durchgeführt von|ausgeführt von)(?:in)?\s{0,10}:\s{0,10}([^\n]+)/i;
// „Unterschrift: M. Weber“ oder „gez. M. Weber“; eine leere Linie („Unterschrift: ______“) zählt nicht
const UNTERSCHRIFT = [/(?:unterschrift|unterzeichnet|signatur)[^:\n]{0,40}:\s{0,10}([^\n]+)/i, /\b(?:gez\.|elektronisch signiert(?: von)?)\s{0,10}:?\s{0,10}([^\n]+)/i];
const MESSGERAET = /(?:messgerät|messgeraet|prüfgerät|pruefgeraet|messmittel)[^:\n]{0,40}:\s{0,10}([^\n]+)/i;
const KALIBRIERUNG = /kalibrier\w{0,20}[^\n]{0,80}?(\d{1,2}[./]\d{2,4}|\d{4})/i;
// Nur wenn gemessen wurde, gehört das Messgerät in den Bericht
const MIT_MESSUNG = /messwert|messprotokoll|messger|prüfger|isolationswiderstand|schleifenimpedanz|erdungswiderstand|schutzleiter|DGUV\s{0,3}(?:vorschrift|V)\s{0,3}3|VDE\s{0,3}010[05]|VDE\s{0,3}070[12]/i;

// Text hinter einem Bezeichner, ohne Unterstriche, Punktlinien und angehängte Bezeichner in derselben Zeile
function wertAus(text, muster) {
  const treffer = text.match(muster);
  if (!treffer) return null;
  const wert = treffer[1]
    .split(/\s{2,}|\t|(?=\b(?:datum|unterschrift|ort|messgerät|prüfgerät)\s*:)/i)[0]
    .replace(/[_.…\-\s]{3,}/g, " ")
    .trim();
  return /[\p{L}\d]{2,}/u.test(wert) ? wert.slice(0, 80) : null;
}

const angabe = (wert) => ({ ok: Boolean(wert), wert: wert || null });

// datum: Durchführungsdatum aus der Zuordnung (ISO). ki: optionale Angaben von Claude, z. B. bei Scans.
export function pruefePflichtangaben(text, { datum = null, ki = null } = {}) {
  const roh = String(text || "");
  const lesbar = roh.trim().length >= 20 || Boolean(ki);
  const pruefer = wertAus(roh, PRUEFER) || ki?.pruefer || null;
  const unterschrift =
    UNTERSCHRIFT.map((m) => wertAus(roh, m)).find(Boolean) || (ki?.unterschrift_vorhanden ? "vorhanden" : null);
  const geraet = wertAus(roh, MESSGERAET) || ki?.messgeraet || null;
  const kalibriert = roh.match(KALIBRIERUNG)?.[1] || null;
  const erforderlich = MIT_MESSUNG.test(roh) || Boolean(ki?.messgeraet);

  return abschliessen({
    lesbar,
    pruefer: angabe(pruefer),
    datum: angabe(datum),
    unterschrift: angabe(unterschrift),
    messgeraet: {
      erforderlich,
      ok: !erforderlich || Boolean(geraet && kalibriert),
      wert: geraet ? `${geraet}${kalibriert && !geraet.includes(kalibriert) ? `, kalibriert ${kalibriert}` : ""}` : null,
    },
  });
}

// vollstaendig: true | false | null (null = Bericht ist nicht lesbar, also keine Aussage)
function abschliessen(p) {
  const alle = p.pruefer.ok && p.datum.ok && p.unterschrift.ok && p.messgeraet.ok;
  return { ...p, vollstaendig: p.lesbar ? alle : null };
}

// Nachgereichte Datei: ergänzt fehlende Angaben. Ist sie nicht lesbar (Foto der unterschriebenen Seite),
// gilt die Unterschrift als nachgereicht; ob sie stimmt, sieht die Objektleitung im Anhang.
export function ergaenze(bisher, neu) {
  const bessere = (feld) => (bisher[feld].ok ? bisher[feld] : neu[feld].ok ? neu[feld] : bisher[feld]);
  return abschliessen({
    lesbar: true,
    pruefer: bessere("pruefer"),
    datum: bessere("datum"),
    unterschrift: neu.lesbar ? bessere("unterschrift") : bisher.unterschrift.ok ? bisher.unterschrift : { ok: true, wert: "nachgereicht, bitte im Anhang prüfen" },
    messgeraet: bisher.messgeraet.ok ? bisher.messgeraet : neu.messgeraet.erforderlich && neu.messgeraet.ok ? neu.messgeraet : bisher.messgeraet,
  });
}
