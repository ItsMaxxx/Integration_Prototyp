"use strict";

// Fachvokabular des technischen FM.
// Jede Gruppe fasst Synonyme/Abkürzungen zusammen, damit "BMA" im Protokoll
// auch zur LV-Position "Brandmeldeanlage" passt. ART_SIGNALE unterscheidet Wartung und SV-Prüfung.

export const BEGRIFFSGRUPPEN = [
  { schluessel: "aufzug", begriffe: ["aufzug", "aufzüge", "aufzugsanlage", "personenaufzug", "lastenaufzug", "fahrstuhl", "fördertechnik"] },
  { schluessel: "bma", begriffe: ["bma", "brandmeldeanlage", "brandmelder", "rauchmelder", "brandmeldezentrale"] },
  { schluessel: "rwa", begriffe: ["rwa", "rauch- und wärmeabzug", "rauchabzug", "wärmeabzug", "entrauchung"] },
  { schluessel: "sprinkler", begriffe: ["sprinkler", "sprinkleranlage", "löschanlage"] },
  { schluessel: "feuerloescher", begriffe: ["feuerlöscher", "handfeuerlöscher", "löscher"] },
  { schluessel: "sicherheitsbeleuchtung", begriffe: ["sicherheitsbeleuchtung", "notbeleuchtung", "fluchtwegbeleuchtung", "notlicht"] },
  { schluessel: "rlt", begriffe: ["rlt", "rlt-anlage", "lüftung", "lüftungsanlage", "raumlufttechnik", "klimaanlage", "lüftungsgerät"] },
  { schluessel: "heizung", begriffe: ["heizung", "heizungsanlage", "kessel", "brennwertkessel", "brenner", "wärmeerzeuger"] },
  { schluessel: "trinkwasser", begriffe: ["trinkwasser", "trinkwasseranlage", "legionellen", "legionellenuntersuchung", "warmwasser"] },
  { schluessel: "blitzschutz", begriffe: ["blitzschutz", "blitzschutzanlage", "erdungsanlage"] },
  { schluessel: "dguv3", begriffe: ["ortsveränderlich", "ortsveränderliche", "betriebsmittel", "dguv v3", "dguv vorschrift 3", "e-check"] },
  { schluessel: "nea", begriffe: ["nea", "netzersatzanlage", "notstrom", "notstromaggregat", "notstromanlage", "aggregat"] },
  { schluessel: "usv", begriffe: ["usv", "unterbrechungsfreie stromversorgung"] },
  { schluessel: "tor", begriffe: ["rolltor", "tor", "toranlage", "sektionaltor", "schranke"] },
  { schluessel: "kaelte", begriffe: ["kälte", "kälteanlage", "kaltwassersatz", "split-gerät"] },
  { schluessel: "hebeanlage", begriffe: ["hebeanlage", "abwasserhebeanlage", "pumpensumpf"] },
  { schluessel: "fettabscheider", begriffe: ["fettabscheider", "abscheider", "ölabscheider"] },
  { schluessel: "feststellanlage", begriffe: ["feststellanlage", "brandschutztür", "brandschutztüren", "rauchschutztür"] },
  { schluessel: "druckbehaelter", begriffe: ["druckbehälter", "ausdehnungsgefäß"] },
];

// Unterscheidende Zusätze (z. B. Nord/Süd, Haus A/B) – helfen, gleichartige Anlagen auseinanderzuhalten
export const ORTSZUSAETZE = [
  "nord", "süd", "ost", "west", "haus a", "haus b", "haus c", "bauteil a", "bauteil b",
  "eg", "ug", "og", "tiefgarage", "dach", "keller", "haupttreppenhaus", "nebentreppenhaus",
];

// Liefert die Schlüssel aller Begriffsgruppen, die in einem Text vorkommen
export function findeGruppen(text) {
  const t = ` ${normalisiere(text)} `;
  const treffer = new Set();
  for (const gruppe of BEGRIFFSGRUPPEN) {
    for (const begriff of gruppe.begriffe) {
      // Wortanfang prüfen, damit "tor" nicht in "motor" trifft
      const re = new RegExp(`(^|[^a-zäöüß])${escapeRegex(begriff)}`, "i");
      if (re.test(t)) {
        treffer.add(gruppe.schluessel);
        break;
      }
    }
  }
  return [...treffer];
}

export function findeOrtszusaetze(text) {
  const t = ` ${normalisiere(text)} `;
  return ORTSZUSAETZE.filter((z) => new RegExp(`[^a-zäöüß]${escapeRegex(z)}[^a-zäöüß]`).test(t));
}

// Art einer Pflicht: Wartung im Turnus oder SV-Prüfung (Sachverständige/Sachkundige) im Prüfintervall.
// SV-Signale gehen vor, weil Wartungsprotokolle oft „nächste Hauptprüfung“ erwähnen, SV-Berichte aber selten „Wartung“.
export const ART_SIGNALE = {
  sv_pruefung: [
    /hauptprüfung/, /zwischenprüfung/, /abnahmeprüfung/, /sachverständig/, /sachkundig/, /prüfsachverständig/,
    /(^|[^a-zäöüß])züs([^a-zäöüß]|$)/, /(^|[^a-zäöüß])tüv([^a-zäöüß]|$)/, /dekra/, /überwachungsstelle/,
    /wiederkehrende prüfung/, /instandhaltungsprüfung/, /(^|\s)prüfung nach/,/e-check/, /prüfbescheinigung/,
  ],
  wartung: [
    /wartung/, /gewartet/, /inspektion/, /filterwechsel/, /probelauf/, /funktionsprüfung/, /instandhaltung([^s]|$)/,
    /reinigung/, /schmierung/,
  ],
};

function zaehleSignale(text, art) {
  return ART_SIGNALE[art].filter((re) => re.test(text)).length;
}

// LV-Import: Art aus der Leistungsbeschreibung ableiten (Hauptprüfung, Sachkundigenprüfung → sv_pruefung)
export function erkenneArt(leistung, anlage = "") {
  const t = normalisiere(leistung || anlage);
  if (zaehleSignale(t, "sv_pruefung") > 0) return "sv_pruefung";
  if (zaehleSignale(t, "wartung") > 0) return "wartung";
  return "sonstiges";
}

// Protokoll: ist es ein Wartungs- oder ein SV-Prüfbericht? null, wenn kein eindeutiges Signal.
// Bei Signalen beider Arten entscheidet der Kopf (Titel) des Berichts.
export function findeArtSignal(text) {
  const t = normalisiere(text);
  const sv = zaehleSignale(t, "sv_pruefung");
  const wartung = zaehleSignale(t, "wartung");
  if (sv > 0 && wartung === 0) return "sv_pruefung";
  if (wartung > 0 && sv === 0) return "wartung";
  if (sv === 0 && wartung === 0) return null;
  const kopf = normalisiere(
    String(text || "")
      .split(/\r?\n/)
      .filter((z) => z.trim())
      .slice(0, 3)
      .join(" "),
  );
  const svKopf = zaehleSignale(kopf, "sv_pruefung");
  const wartungKopf = zaehleSignale(kopf, "wartung");
  if (svKopf > wartungKopf) return "sv_pruefung";
  if (wartungKopf > svKopf) return "wartung";
  return null;
}

// Equipment-Nr. als eigenständiges Token im Text finden; Trennzeichen dürfen abweichen (AZ-0417 = AZ 0417 = AZ0417)
export function enthaeltEquipmentNr(text, equipmentNr) {
  const teile = String(equipmentNr || "")
    .toLowerCase()
    .split(/[^a-z0-9äöüß]+/)
    .filter(Boolean);
  if (teile.length === 0 || teile.join("").length < 4) return false;
  const muster = teile.map(escapeRegex).join("[\\s\\-/._]*");
  return new RegExp(`(^|[^a-z0-9äöüß])${muster}([^a-z0-9äöüß]|$)`, "i").test(String(text || "").toLowerCase());
}

// Normen/Rechtsgrundlagen erkennen (DIN, VDE, DGUV, BetrSichV, VDI, TrinkwV …)
const NORM_REGEX =
  /\b(DIN(?:\s?EN)?(?:\s?ISO)?\s?\d{2,5}(?:[-–]\d+)*|VDE\s?\d{4}(?:[-–]\d+)*|DGUV\s?(?:Vorschrift|Regel|Information|V)?\s?\d+(?:[.-]\d+)*|BetrSichV(?:\s?§\s?\d+)?|TrinkwV(?:\s?§\s?\d+)?|VDI\s?\d{4}|ASR\s?A\d(?:\.\d+)?|VdS\s?\d+|ArbStättV|PrüfVO|GEG)/gi;

export function findeNormen(text) {
  if (!text) return [];
  const treffer = text.match(NORM_REGEX) || [];
  return [...new Set(treffer.map((n) => n.replace(/\s+/g, " ").trim()))];
}

// Zyklus-Angabe → Monate (null, wenn nichts erkannt wurde)
export function zyklusInMonate(wert) {
  if (wert === undefined || wert === null || wert === "") return null;
  if (typeof wert === "number") return wert > 0 ? Math.round(wert) : null;
  const t = normalisiere(String(wert));

  const tabelle = [
    [/wöchentlich|woechentlich/, 1], // Prototyp: kleinste Planungseinheit ist ein Monat
    [/monatlich|1\s*x?\s*(im|pro|je)\s*monat|jeden monat/, 1],
    [/zweimonatlich|alle\s*2\s*monate/, 2],
    [/viertel\s*jährlich|vierteljährlich|quartal|alle\s*3\s*monate|4\s*x?\s*(im|pro|je)\s*jahr/, 3],
    [/halb\s*jährlich|halbjährlich|alle\s*6\s*monate|2\s*x?\s*(im|pro|je)\s*jahr/, 6],
    [/(zwei|2)[\s-]*jährlich|alle\s*(2|zwei)\s*jahre/, 24],
    [/(drei|3)[\s-]*jährlich|alle\s*(3|drei)\s*jahre/, 36],
    [/(vier|4)[\s-]*jährlich|alle\s*(4|vier)\s*jahre/, 48],
    [/(fünf|5)[\s-]*jährlich|alle\s*(5|fünf)\s*jahre/, 60],
    [/jährlich|1\s*x?\s*(im|pro|je)\s*jahr|einmal\s*(im|pro)\s*jahr/, 12],
  ];
  for (const [re, monate] of tabelle) if (re.test(t)) return monate;

  // "6 Monate", "12 M", "24"
  const monate = t.match(/(?<!\d)(\d{1,4})\s{0,3}(monate|monat|mon|m)\b/);
  if (monate) return parseInt(monate[1], 10);
  const jahre = t.match(/(?<!\d)(\d{1,3})\s{0,3}(jahre|jahr|j)\b/);
  if (jahre) return parseInt(jahre[1], 10) * 12;
  if (/^\d+$/.test(t.trim())) return parseInt(t, 10);
  return null;
}

// Stichworte für das Matching: Begriffsgruppen + Ortszusätze
export function erzeugeStichworte(...texte) {
  const gesamt = texte.filter(Boolean).join(" ");
  return [...findeGruppen(gesamt), ...findeOrtszusaetze(gesamt)].join(",");
}

export function normalisiere(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
