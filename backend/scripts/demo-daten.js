"use strict";

import crypto from "crypto";

// Gemeinsame Demo-Daten für den Seed und die Beispieldateien in samples/

export const NACHUNTERNEHMER = [
  { firma: "Aufzüge Rhein-Main GmbH", ansprechpartner: "Frau Becker", email: "service@aufzuege-rm.example", telefon: "069 123456", konditionen: "Rahmenvertrag 2026, 14 Tage Zahlungsziel" },
  { firma: "Brandschutztechnik Hessen GmbH", ansprechpartner: "Herr Yilmaz", email: "wartung@bs-hessen.example", telefon: "06151 98765", konditionen: "Festpreis je Inspektion" },
  { firma: "Elektro Schwerer GmbH", ansprechpartner: "Herr Schwerer", email: "info@elektro-schwerer.example", telefon: "0611 55443", konditionen: "Stundensatz 68 €" },
  { firma: "Labor Aqua Analytik", ansprechpartner: "Dr. Roth", email: "proben@aqua-analytik.example", telefon: "06131 22110", konditionen: "Probenahme inkl. Befund" },
  { firma: "Torservice Süd", ansprechpartner: "Herr Klein", email: "service@torservice.example", telefon: "0621 77889", konditionen: "Jahrespauschale" },
];

// Organisationsebenen: Unternehmen › Niederlassung › Bereich; die Objekte hängen an den Bereichen.
// Größen wie in den Interviews: etwa 10 Bereiche je Niederlassung, 6 bis 7 Objekte je Bereich.
// anlauf: In der ersten Zeit (älter als 5 Monate) kamen Nachweise so viel häufiger zu spät als laut ZUVERLAESSIGKEIT.
export const EINHEITEN = {
  unternehmen: { name: "PROOFM Demo GmbH", slug: "proofm-demo", zielQuote: 95, freigabeGrenzeEur: 5000 },
  niederlassung: { name: "Niederlassung Rhein-Main", slug: "rhein-main" },
  bereiche: [
    { name: "Bereich Frankfurt", slug: "frankfurt", anlauf: 1.5 },
    { name: "Bereich Wiesbaden", slug: "wiesbaden" },
    { name: "Bereich Darmstadt", slug: "darmstadt", anlauf: 3 },
    { name: "Bereich Mainz", slug: "mainz", anlauf: 1.2 },
    { name: "Bereich Offenbach", slug: "offenbach", anlauf: 2.5 },
    { name: "Bereich Hanau", slug: "hanau" },
    { name: "Bereich Bad Homburg", slug: "bad-homburg", anlauf: 0.6 },
    { name: "Bereich Rüsselsheim", slug: "ruesselsheim", anlauf: 1.8 },
    { name: "Bereich Aschaffenburg", slug: "aschaffenburg", anlauf: 1.3 },
    { name: "Bereich Friedberg", slug: "friedberg", anlauf: 1.5 },
  ],
};

// nu = Index in NACHUNTERNEHMER. Ohne nu und ohne Kostenstelle ist eine Leistung nicht vergeben
// → sobald ihre Vorwarnzeit läuft, steht sie auf „Jetzt beauftragen“ (gelb).
// letzteVorMonaten: letzte Durchführung vor Planstart; der Folgetermin rechnet rollierend ab diesem Datum.
export const LV_POSITIONEN = [
  { posNr: "1.1", anlage: "Personenaufzug Haupttreppenhaus", gewerk: "Fördertechnik", leistung: "Wartung nach Herstellervorgaben", norm: "DIN EN 13015", zyklus: "halbjährlich", zyklusMonate: 6, preis: 480, verantwortung: "extern", nu: 0 },
  { posNr: "1.2", anlage: "Personenaufzug Haupttreppenhaus", gewerk: "Fördertechnik", leistung: "Hauptprüfung durch zugelassene Überwachungsstelle", norm: "BetrSichV § 16", zyklus: "zweijährlich", zyklusMonate: 24, preis: 650, verantwortung: "extern", letzteVorMonaten: 19 },
  { posNr: "2.1", anlage: "Brandmeldeanlage (BMA)", gewerk: "Brandschutz", leistung: "Inspektion und Wartung inkl. Meldertausch nach Bedarf", norm: "DIN 14675, VDE 0833", zyklus: "vierteljährlich", zyklusMonate: 3, preis: 390, verantwortung: "extern", nu: 1 },
  { posNr: "2.2", anlage: "Rauch- und Wärmeabzugsanlage (RWA)", gewerk: "Brandschutz", leistung: "Wartung und Funktionsprüfung", norm: "DIN 18232", zyklus: "jährlich", zyklusMonate: 12, preis: 520, verantwortung: "extern", nu: 1 },
  { posNr: "2.3", anlage: "Feuerlöscher (42 Stück)", gewerk: "Brandschutz", leistung: "Instandhaltungsprüfung", norm: "DIN 14406-4", zyklus: "zweijährlich", zyklusMonate: 24, preis: 210, verantwortung: "extern", nu: 1 },
  { posNr: "2.4", anlage: "Sicherheitsbeleuchtung", gewerk: "Elektro", leistung: "Funktionsprüfung und Dokumentation", norm: "DIN EN 50172", zyklus: "jährlich", zyklusMonate: 12, preis: 300, verantwortung: "intern", kostenstelle: "KST 4711 Elektro" },
  { posNr: "2.5", anlage: "Brandmeldeanlage (BMA)", gewerk: "Brandschutz", leistung: "Wiederkehrende Prüfung durch Prüfsachverständigen", norm: "PrüfVO", zyklus: "dreijährlich", zyklusMonate: 36, preis: 780, verantwortung: "extern", letzteVorMonaten: 9 },
  { posNr: "3.1", anlage: "RLT-Anlage Bürotrakt Nord", gewerk: "Lüftung/Klima", leistung: "Wartung inkl. Filterwechsel", norm: "VDI 6022", zyklus: "halbjährlich", zyklusMonate: 6, preis: 440, verantwortung: "intern", kostenstelle: "KST 4712 HLS" },
  { posNr: "3.2", anlage: "RLT-Anlage Bürotrakt Süd", gewerk: "Lüftung/Klima", leistung: "Wartung inkl. Filterwechsel", norm: "VDI 6022", zyklus: "halbjährlich", zyklusMonate: 6, preis: 440, verantwortung: "intern", kostenstelle: "KST 4712 HLS" },
  { posNr: "4.1", anlage: "Heizungsanlage Gas-Brennwertkessel", gewerk: "Heizung", leistung: "Jahreswartung Kessel und Brenner", norm: "DIN EN 15378", zyklus: "jährlich", zyklusMonate: 12, preis: 450, verantwortung: "intern", kostenstelle: "KST 4712 HLS" },
  { posNr: "4.2", anlage: "Trinkwasseranlage", gewerk: "Sanitär", leistung: "Legionellenuntersuchung (Probenahme an 6 Stellen)", norm: "TrinkwV § 31", zyklus: "jährlich", zyklusMonate: 12, preis: 380, verantwortung: "extern", nu: 3 },
  { posNr: "5.1", anlage: "Blitzschutzanlage", gewerk: "Elektro", leistung: "Wiederkehrende Prüfung", norm: "DIN EN 62305-3", zyklus: "jährlich", zyklusMonate: 12, preis: 360, verantwortung: "extern", nu: 2, letzteVorMonaten: 14 },
  { posNr: "5.2", anlage: "Ortsveränderliche elektrische Betriebsmittel", gewerk: "Elektro", leistung: "Prüfung nach DGUV Vorschrift 3", norm: "DGUV Vorschrift 3", zyklus: "jährlich", zyklusMonate: 12, preis: 620, verantwortung: "intern", kostenstelle: "KST 4711 Elektro" },
  { posNr: "5.3", anlage: "Netzersatzanlage (NEA)", gewerk: "Elektro", leistung: "Probelauf unter Last", norm: "DIN 6280-13", zyklus: "monatlich", zyklusMonate: 1, preis: 95, verantwortung: "intern", kostenstelle: "KST 4711 Elektro" },
  { posNr: "6.1", anlage: "Rolltor Tiefgarage", gewerk: "Tore/Türen", leistung: "Sachkundigenprüfung", norm: "ASR A1.7", zyklus: "jährlich", zyklusMonate: 12, preis: 180, verantwortung: "extern", nu: 4 },
];

// Filiale Wiesbaden Wilhelmstraße
export const LV_POSITIONEN_FILIALE = [
  { posNr: "1.1", anlage: "Brandmeldeanlage (BMA)", gewerk: "Brandschutz", leistung: "Inspektion und Wartung", norm: "DIN 14675", zyklusMonate: 3, preis: 290, verantwortung: "extern", nu: 1 },
  { posNr: "1.2", anlage: "Feuerlöscher (12 Stück)", gewerk: "Brandschutz", leistung: "Instandhaltungsprüfung", norm: "DIN 14406-4", zyklusMonate: 24, preis: 90, verantwortung: "extern", nu: 1 },
  { posNr: "2.1", anlage: "Klimaanlage Kundenhalle", gewerk: "Lüftung/Klima", leistung: "Wartung Split-Geräte", norm: "VDI 6022", zyklusMonate: 6, preis: 260, verantwortung: "intern", kostenstelle: "KST 4712 HLS" },
  { posNr: "3.1", anlage: "Ortsveränderliche elektrische Betriebsmittel", gewerk: "Elektro", leistung: "Prüfung nach DGUV Vorschrift 3", norm: "DGUV Vorschrift 3", zyklusMonate: 12, preis: 210, verantwortung: "intern", kostenstelle: "KST 4711 Elektro" },
  { posNr: "3.2", anlage: "Sicherheitsbeleuchtung", gewerk: "Elektro", leistung: "Funktionsprüfung", norm: "DIN EN 50172", zyklusMonate: 12, preis: 150, verantwortung: "intern", kostenstelle: "KST 4711 Elektro" },
];

// Stammdaten der Anlagen im Bürohaus (Schlüssel = Anlagenname aus dem LV).
// Die Equipment-Nr. ist das stärkste Merkmal der Proof-Engine; die Beispielprotokolle nennen sie teilweise.
export const ANLAGEN_STAMMDATEN = {
  "Personenaufzug Haupttreppenhaus": { equipmentNr: "AZ-0417", hersteller: "Schindler", baujahr: 2011, standort: "Haupttreppenhaus, EG bis 6. OG", pruforganisation: "TÜV Hessen (ZÜS)", ansprechpartner: "Frau Becker, 069 123456" },
  "Brandmeldeanlage (BMA)": { equipmentNr: "BMA-0102", baujahr: 2014, standort: "Brandmeldezentrale Foyer EG", pruforganisation: "Prüfsachverständiger nach PrüfVO", ansprechpartner: "Herr Yilmaz, 06151 98765" },
  "RLT-Anlage Bürotrakt Nord": { equipmentNr: "RLT-N-01", baujahr: 2015, standort: "Technikzentrale Dach, Bürotrakt Nord" },
  "RLT-Anlage Bürotrakt Süd": { equipmentNr: "RLT-S-02", baujahr: 2015, standort: "Technikzentrale Dach, Bürotrakt Süd" },
  "Netzersatzanlage (NEA)": { equipmentNr: "NEA-01", baujahr: 2012, standort: "Untergeschoss" },
};

// Positionen, deren letzte fällige Wartung im Demo-Objekt bewusst offen bleibt
// → rot im Dashboard; die Beispielprotokolle in samples/ schließen diese Lücken
export const OFFEN_LASSEN = ["1.1", "2.1", "3.1", "3.2", "5.1"];

// ---------------------------------------------------------------------------
// Portfolio für die Cockpits: 10 Bereiche, 64 Objekte. Alles frei erfunden.
// ---------------------------------------------------------------------------

// Erfundene Person mit eigenem Demo-Zugang: E-Mail vorname.nachname@proofm.de, Passwort Nachname-1234.
// Die Ziffern hängen fest an der E-Mail, damit jede Person nach jedem Neustart dasselbe Passwort hat. Das ist bewusst
// kein Geheimnis: Die Personen sind erfunden, die Passwörter stehen öffentlich im Repo.
const ascii = (s) =>
  s
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue")
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const person = (name) => {
  const email = `${ascii(name).toLowerCase().replace(" ", ".")}@proofm.de`;
  const ziffern = 1000 + (crypto.createHash("sha256").update(email).digest().readUInt16BE(0) % 9000);
  return { name, email, passwort: `${ascii(name.split(" ").at(-1))}-${ziffern}` };
};

// Die drei Hauptkonten, je Ebene eines: Objektleitung des Bürohauses Mainzer Landstraße, Bereichsleitung Frankfurt,
// Niederlassungsleitung Rhein-Main. Sie bekommen als einzige E-Mails (nur mit SMTP_HOST).
export const HAUPTKONTEN = {
  objektleitung: person("Martin Schneider"),
  bereichsleitung: person("Claudia Berger"),
  niederlassungsleitung: person("Thomas Reuter"),
};

// Eine Objektleitung hat genau ein Objekt. Diese hier melden sich mit ihrem Demo-Zugang an und bekommen keine E-Mails.
// Das Objekt ohne Objektleitung (Bürohaus Mainzer Landstraße) gehört dem Hauptkonto der Objektleitung.
// Erfundene Bereichsleitungen der übrigen Bereiche (Frankfurt hat das Demo-Konto der Bereichsleitung). Sie melden sich
// mit ihrem Demo-Zugang an und bekommen keine E-Mails; die Niederlassung sieht sie als Ansprechpartner je Bereich.
export const BEREICHSLEITUNGEN = {
  wiesbaden: person("Markus Lehmann"),
  darmstadt: person("Sabine Koch"),
  mainz: person("Daniel Weber"),
  offenbach: person("Andrea Schäfer"),
  hanau: person("Michael Becker"),
  "bad-homburg": person("Katrin Meyer"),
  ruesselsheim: person("Stefan Wagner"),
  aschaffenburg: person("Julia Zimmermann"),
  friedberg: person("Oliver Hartung"),
};

export const OBJEKTLEITUNGEN = {
  hartmann: person("Nina Hartmann"),
  kraemer: person("Jana Krämer"),
  aydin: person("Selin Aydin"),
  wolf: person("Tobias Wolf"),
  lorenz: person("Petra Lorenz"),
  fuchs: person("Daniel Fuchs"),
  vogel: person("Miriam Vogel"),
  braun: person("Stefan Braun"),
  keller: person("Anja Keller"),
  demir: person("Emre Demir"),
  schuster: person("Katrin Schuster"),
  neumann: person("Jens Neumann"),
  petrovic: person("Ivana Petrović"),
  roth: person("Sabine Roth"),
  winkler: person("Markus Winkler"),
  albrecht: person("Lena Albrecht"),
  // Wiesbaden (Zugänge)
  hoffmann: person("Lukas Hoffmann"),
  richter: person("Julia Richter"),
  // Mainz
  schmitt: person("Carina Schmitt"),
  weber: person("Florian Weber"),
  kaya: person("Aylin Kaya"),
  schulz: person("Benedikt Schulz"),
  zimmermann: person("Laura Zimmermann"),
  krueger: person("Hannah Krüger"),
  hartwig: person("Oliver Hartwig"),
  // Offenbach
  arslan: person("Mehmet Arslan"),
  lang: person("Sophie Lang"),
  schaefer: person("Kevin Schäfer"),
  jung: person("Natalie Jung"),
  hahn: person("Patrick Hahn"),
  popescu: person("Elena Popescu"),
  // Hanau
  bauer: person("Christian Bauer"),
  franke: person("Vanessa Franke"),
  moeller: person("Simon Möller"),
  kuehn: person("Teresa Kühn"),
  schreiber: person("Dominik Schreiber"),
  lehmann: person("Marie Lehmann"),
  // Bad Homburg
  kowalski: person("Andreas Kowalski"),
  busch: person("Lisa Busch"),
  engel: person("Tim Engel"),
  peters: person("Johanna Peters"),
  horn: person("Felix Horn"),
  sauer: person("Nadine Sauer"),
  brandt: person("Max Brandt"),
  // Rüsselsheim
  krause: person("Isabel Krause"),
  oezdemir: person("Yusuf Özdemir"),
  hein: person("Clara Hein"),
  seidel: person("Jonas Seidel"),
  graf: person("Melanie Graf"),
  ludwig: person("Sebastian Ludwig"),
  // Aschaffenburg
  markovic: person("Ana Marković"),
  kaiser: person("Philipp Kaiser"),
  haas: person("Kerstin Haas"),
  pohl: person("Moritz Pohl"),
  schuetz: person("Eva Schütz"),
  kern: person("Rainer Kern"),
  // Friedberg
  vogt: person("Lea Vogt"),
  ernst: person("Jan Ernst"),
  beck: person("Martina Beck"),
  frey: person("Robert Frey"),
  otto: person("Svenja Otto"),
  lindner: person("Erik Lindner"),
  wagner: person("Paula Wagner"),
};

// Anteil verspäteter Nachweise und Anteil der Berichte mit fehlender Pflichtangabe je Firma (Index in NACHUNTERNEHMER).
// Daraus entstehen der Verlauf der Nachweisquote und die Pünktlichkeit der Nachunternehmer.
export const ZUVERLAESSIGKEIT = {
  0: { spaet: 0.06, luecken: 0.03 },
  1: { spaet: 0.26, luecken: 0.1 },
  2: { spaet: 0.16, luecken: 0.14 },
  3: { spaet: 0.04, luecken: 0 },
  4: { spaet: 0.1, luecken: 0.06 },
  intern: { spaet: 0.08, luecken: 0.03 },
};

const TECHNIK = { verantwortung: "intern", kostenstelle: "KST 4712 HLS" };
const ELEKTRO = { verantwortung: "intern", kostenstelle: "KST 4711 Elektro" };
const firma = (nu) => ({ verantwortung: "extern", nu });

const KATALOG = {
  aufzug: { anlage: "Personenaufzug", gewerk: "Fördertechnik", leistung: "Wartung nach Herstellervorgaben", norm: "DIN EN 13015", zyklusMonate: 6, preis: 480, ...firma(0) },
  aufzugHp: { anlage: "Personenaufzug", gewerk: "Fördertechnik", leistung: "Hauptprüfung durch zugelassene Überwachungsstelle", norm: "BetrSichV § 16", zyklusMonate: 24, preis: 650, ...firma(0) },
  rolltreppe: { anlage: "Fahrtreppen Mall", gewerk: "Fördertechnik", leistung: "Wartung nach Herstellervorgaben", norm: "DIN EN 115", zyklusMonate: 3, preis: 720, ...firma(0) },
  bma: { anlage: "Brandmeldeanlage (BMA)", gewerk: "Brandschutz", leistung: "Inspektion und Wartung", norm: "DIN 14675, VDE 0833", zyklusMonate: 3, preis: 390, ...firma(1) },
  rwa: { anlage: "Rauch- und Wärmeabzugsanlage (RWA)", gewerk: "Brandschutz", leistung: "Wartung und Funktionsprüfung", norm: "DIN 18232", zyklusMonate: 12, preis: 520, ...firma(1) },
  sprinkler: { anlage: "Sprinkleranlage", gewerk: "Brandschutz", leistung: "Wartung und Funktionsprüfung", norm: "DIN EN 12845", zyklusMonate: 6, preis: 890, ...firma(1) },
  sprinklerSv: { anlage: "Sprinkleranlage", gewerk: "Brandschutz", leistung: "Wiederkehrende Prüfung durch Prüfsachverständigen", norm: "PrüfVO", zyklusMonate: 12, preis: 1150, ...firma(1) },
  loescher: { anlage: "Feuerlöscher", gewerk: "Brandschutz", leistung: "Instandhaltungsprüfung", norm: "DIN 14406-4", zyklusMonate: 24, preis: 180, ...firma(1) },
  tueren: { anlage: "Brandschutztüren mit Feststellanlage", gewerk: "Brandschutz", leistung: "Wartung und Funktionsprüfung", norm: "DIN 14677", zyklusMonate: 12, preis: 340, ...firma(1) },
  notlicht: { anlage: "Sicherheitsbeleuchtung", gewerk: "Elektro", leistung: "Funktionsprüfung und Dokumentation", norm: "DIN EN 50172", zyklusMonate: 12, preis: 300, ...ELEKTRO },
  dguv: { anlage: "Ortsveränderliche elektrische Betriebsmittel", gewerk: "Elektro", leistung: "Prüfung nach DGUV Vorschrift 3", norm: "DGUV Vorschrift 3", zyklusMonate: 12, preis: 540, ...firma(2) },
  blitz: { anlage: "Blitzschutzanlage", gewerk: "Elektro", leistung: "Wiederkehrende Prüfung", norm: "DIN EN 62305-3", zyklusMonate: 12, preis: 360, ...firma(2) },
  usv: { anlage: "USV-Anlage", gewerk: "Elektro", leistung: "Wartung inkl. Batterietest", norm: "DIN EN 62040", zyklusMonate: 6, preis: 610, ...firma(2) },
  nea: { anlage: "Netzersatzanlage (NEA)", gewerk: "Elektro", leistung: "Probelauf unter Last", norm: "DIN 6280-13", zyklusMonate: 3, preis: 190, ...ELEKTRO },
  rlt: { anlage: "RLT-Anlage", gewerk: "Lüftung/Klima", leistung: "Wartung inkl. Filterwechsel", norm: "VDI 6022", zyklusMonate: 6, preis: 440, ...TECHNIK },
  kaelte: { anlage: "Kälteanlage", gewerk: "Lüftung/Klima", leistung: "Wartung inkl. Dichtheitskontrolle", norm: "DIN EN 378", zyklusMonate: 12, preis: 580, ...TECHNIK },
  heizung: { anlage: "Heizungsanlage", gewerk: "Heizung", leistung: "Jahreswartung Wärmeerzeuger", norm: "DIN EN 15378", zyklusMonate: 12, preis: 450, ...TECHNIK },
  trinkwasser: { anlage: "Trinkwasseranlage", gewerk: "Sanitär", leistung: "Legionellenuntersuchung", norm: "TrinkwV § 31", zyklusMonate: 12, preis: 380, ...firma(3) },
  hebeanlage: { anlage: "Abwasserhebeanlage", gewerk: "Sanitär", leistung: "Wartung und Reinigung", norm: "DIN EN 12056-4", zyklusMonate: 6, preis: 210, ...TECHNIK },
  tor: { anlage: "Rolltore", gewerk: "Tore/Türen", leistung: "Sachkundigenprüfung", norm: "ASR A1.7", zyklusMonate: 12, preis: 260, ...firma(4) },
};

// NICHT_VERGEBEN: kein Nachunternehmer und keine Kostenstelle → zählt gegen „Vergabe gesichert“
const NICHT_VERGEBEN = { verantwortung: "extern", nu: undefined, kostenstelle: undefined };

// Stellt die Leistungen eines Objekts aus dem Katalog zusammen: "bma" oder ["bma", { Abweichungen }].
// Die Positionsnummern zählen je Gewerk (1.1, 1.2, 2.1 …). Abweichungen für den Seed:
//   fristVorMonaten   eine Frist liegt am Ende des Monats vor n Monaten (negativ = in der Zukunft)
//   letzteVorMonaten  letzte Durchführung vor n Monaten, der nächste Termin rechnet ab diesem Datum
//   offen             der letzte vergangene Termin bleibt ohne Nachweis → überfällig
function leistungen(...eintraege) {
  const gewerke = [];
  const anzahl = {};
  return eintraege.map((eintrag) => {
    const [schluessel, abweichung] = [].concat(eintrag);
    const p = { ...KATALOG[schluessel], ...abweichung };
    if (!gewerke.includes(p.gewerk)) gewerke.push(p.gewerk);
    anzahl[p.gewerk] = (anzahl[p.gewerk] || 0) + 1;
    return { ...p, posNr: `${gewerke.indexOf(p.gewerk) + 1}.${anzahl[p.gewerk]}` };
  });
}

// maengel: an den letzten Bericht der Position posNr; stufe = erreichter Status, seitTagen = seit wann er bearbeitet wird
// prueffall: Bericht, den die Nachweis-Engine nicht sicher zuordnen kann; er wartet seit tage Tagen. Nicht im Objekt der
// Demo-Objektleitung: In den Produkttests (H4) sollen Testpersonen den ersten Prüffall selbst auslösen und finden.
export const OBJEKTE = [
  // Bereich Frankfurt: zwei Objekte zum Eingreifen, zwei zum Beobachten, zwei im Plan
  {
    bereich: "frankfurt", name: "Bürohaus Mainzer Landstraße", slug: "mainzer-landstrasse",
    adresse: "Mainzer Landstraße 120, 60327 Frankfurt am Main", auftraggeber: "Bank AG – Corporate FM",
    monateZurueck: 8, // make-samples.js rechnet mit demselben Planstart
    positionen: LV_POSITIONEN.map((p) => ({ ...p, offen: OFFEN_LASSEN.includes(p.posNr) })),
    stammdaten: ANLAGEN_STAMMDATEN,
    maengel: [
      { posNr: "2.2", beschreibung: "RWA-Klappe Treppenhaus 3. OG schließt nicht vollständig – Antrieb tauschen", kategorie: "geringer Mangel", stufe: "gemeldet", seitTagen: 24, fristInTagen: 45 },
      { posNr: "1.1", beschreibung: "Notrufsystem der Kabine erneuern", kategorie: "erheblicher Mangel", stufe: "freigabe", seitTagen: 18, fristInTagen: 90, angebotEur: 6400 },
    ],
  },
  {
    bereich: "frankfurt", name: "Logistikzentrum Fechenheim", slug: "fechenheim",
    adresse: "Industriering 8, 60386 Frankfurt am Main", auftraggeber: "Kontor Logistik GmbH", objektleitung: "kraemer", monateZurueck: 12,
    positionen: leistungen(
      "sprinkler", ["sprinklerSv", { offen: true, fristVorMonaten: 1 }], "bma", ["loescher", { anlage: "Feuerlöscher (86 Stück)" }],
      ["notlicht", { offen: true, fristVorMonaten: 1 }], ["dguv", { fristVorMonaten: -3, ...NICHT_VERGEBEN }], ["tor", { anlage: "Sektionaltore Verladung (14 Stück)" }], "hebeanlage",
    ),
    maengel: [{ posNr: "1.1", beschreibung: "Alarmventilstation undicht, Dichtung und Ventilteller ersetzen", kategorie: "erheblicher Mangel", stufe: "beauftragt", seitTagen: 40, fristInTagen: 20, angebotEur: 2850 }],
    prueffall: {
      tage: 7, nu: 1, dateiname: "Pruefbericht_Sprinkler_Fechenheim.txt",
      text: ["Prüfbericht Sprinkleranlage", "Objekt: Logistikzentrum Fechenheim", "Wiederkehrende Prüfung durch Prüfsachverständigen", "Prüfdatum: {datum}", "Prüfer: Herr Yilmaz", "Ergebnis: Anlage betriebsbereit.", "Unterschrift: ______________"],
    },
  },
  {
    bereich: "frankfurt", name: "Einkaufszentrum Westpark", slug: "westpark",
    adresse: "Westparkallee 1, 60326 Frankfurt am Main", auftraggeber: "Westpark Center GmbH", objektleitung: "hartmann", monateZurueck: 12,
    positionen: leistungen(
      "rolltreppe", ["aufzug", { anlage: "Glasaufzug Mall" }], "sprinkler", ["sprinklerSv", { fristVorMonaten: 5 }], "bma", ["rwa", { fristVorMonaten: -4, ...NICHT_VERGEBEN }],
      ["rlt", { anlage: "RLT-Anlage Mall" }], "kaelte", "trinkwasser",
    ),
    stammdaten: {
      "Fahrtreppen Mall": { equipmentNr: "FT-0210", baujahr: 2016, standort: "Mall, EG bis 2. OG", ansprechpartner: "Frau Becker, 069 123456" },
      "Glasaufzug Mall": { equipmentNr: "AZ-0533", hersteller: "Schindler", baujahr: 2016, standort: "Mall Mitte, UG bis 2. OG", pruforganisation: "TÜV Hessen (ZÜS)" },
      Sprinkleranlage: { equipmentNr: "SPR-0021", baujahr: 2016, standort: "Sprinklerzentrale UG" },
    },
    maengel: [{ posNr: "1.1", beschreibung: "Handlauf der Fahrtreppe 2 eingerissen, austauschen", kategorie: "geringer Mangel", stufe: "behoben", seitTagen: 33, fristInTagen: 10, angebotEur: 1280 }],
  },
  {
    bereich: "frankfurt", name: "Bürocampus Niederrad", slug: "niederrad",
    adresse: "Campusallee 15, 60528 Frankfurt am Main", auftraggeber: "Campus Invest KG", objektleitung: "aydin", monateZurueck: 12,
    positionen: leistungen(
      "aufzug", "aufzugHp", "bma", "tueren", ["rlt", { anlage: "RLT-Anlage Haus A" }], ["rlt", { anlage: "RLT-Anlage Haus B" }], "heizung",
      ["trinkwasser", { anlage: "Trinkwasseranlage Haus A", offen: true, fristVorMonaten: 1 }], ["trinkwasser", { anlage: "Trinkwasseranlage Haus B", fristVorMonaten: -1 }],
    ),
    maengel: [{ posNr: "2.1", beschreibung: "Drei Rauchmelder im 2. OG verschmutzt, tauschen", kategorie: "geringer Mangel", stufe: "angebot", seitTagen: 21, fristInTagen: 40 }],
    prueffall: {
      tage: 9, nu: 3, dateiname: "Laborbefund_Trinkwasser_Niederrad.txt",
      text: ["Laborbefund Trinkwasser", "Objekt: Bürocampus Niederrad", "Legionellenuntersuchung nach TrinkwV, 6 Probenahmestellen", "Prüfdatum: {datum}", "Prüfer: Dr. Roth", "Ergebnis: alle Proben unter dem technischen Maßnahmenwert.", "Unterschrift: Dr. Roth"],
    },
  },
  {
    bereich: "frankfurt", name: "Hotel Ostend", slug: "ostend",
    adresse: "Hafenpromenade 22, 60314 Frankfurt am Main", auftraggeber: "Ostend Hotelbetriebs GmbH", objektleitung: "wolf", monateZurueck: 11,
    positionen: leistungen("aufzug", "bma", "loescher", "notlicht", ["rlt", { anlage: "RLT-Anlage Küche" }], "heizung", "trinkwasser"),
  },
  {
    bereich: "frankfurt", name: "Wohnanlage Riedberg", slug: "riedberg",
    adresse: "Am Hügelpark 3–9, 60438 Frankfurt am Main", auftraggeber: "Wohnbau Riedberg eG", objektleitung: "keller", monateZurueck: 10,
    positionen: leistungen("aufzug", "rwa", "heizung", "trinkwasser", "hebeanlage", ["tor", { anlage: "Garagentor Tiefgarage" }]),
  },

  // Bereich Wiesbaden: läuft, ein Objekt zum Beobachten
  {
    bereich: "wiesbaden", name: "Filiale Wiesbaden Wilhelmstraße", slug: "wilhelmstrasse",
    adresse: "Wilhelmstraße 40, 65183 Wiesbaden", auftraggeber: "Bank AG – Corporate FM", objektleitung: "lorenz", monateZurueck: 10,
    positionen: LV_POSITIONEN_FILIALE,
  },
  {
    bereich: "wiesbaden", name: "Technologiepark Kastel", slug: "technologiepark-kastel",
    adresse: "Forschungsstraße 5, 55252 Wiesbaden", auftraggeber: "TP Kastel Verwaltungs GmbH", objektleitung: "fuchs", monateZurueck: 12,
    positionen: leistungen(
      "aufzug", ["bma", { offen: true, fristVorMonaten: 1 }], "loescher", ["dguv", { fristVorMonaten: -2, ...NICHT_VERGEBEN }],
      ["rlt", { anlage: "RLT-Anlage Labortrakt", offen: true, fristVorMonaten: 1 }], "kaelte", "heizung", "trinkwasser",
    ),
  },
  {
    bereich: "wiesbaden", name: "Verwaltungsgebäude Biebrich", slug: "biebrich",
    adresse: "Rheingaublick 12, 65203 Wiesbaden", auftraggeber: "Versorgungswerk Biebrich", objektleitung: "demir", monateZurueck: 12,
    positionen: leistungen("aufzug", ["aufzugHp", { letzteVorMonaten: 12 }], "bma", "tueren", "notlicht", "dguv", "heizung"),
    maengel: [{ posNr: "2.2", beschreibung: "Feststellanlage 1. OG löst verzögert aus", kategorie: "erheblicher Mangel", stufe: "nachpruefung", seitTagen: 95, fristInTagen: -30, angebotEur: 740 }],
  },
  {
    bereich: "wiesbaden", name: "Seniorenresidenz Sonnenberg", slug: "sonnenberg",
    adresse: "Burgwiesenweg 4, 65191 Wiesbaden", auftraggeber: "Residenz Sonnenberg gGmbH", objektleitung: "schuster", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "rwa", "notlicht", "nea", "trinkwasser", "hebeanlage"),
  },
  {
    bereich: "wiesbaden", name: "Ärztehaus Schierstein", slug: "schierstein",
    adresse: "Hafenblick 7, 65201 Wiesbaden", auftraggeber: "Ärztehaus Schierstein GbR", objektleitung: "neumann", monateZurueck: 9,
    positionen: leistungen("aufzug", "loescher", "dguv", ["rlt", { anlage: "RLT-Anlage OP-Bereich" }], "trinkwasser"),
  },

  // Bereich Darmstadt: holt auf, ein Objekt zum Eingreifen, eines zum Beobachten
  {
    bereich: "darmstadt", name: "Laborgebäude Darmstadt Nord", slug: "laborgebaeude-nord",
    adresse: "Institutsweg 30, 64293 Darmstadt", auftraggeber: "Analytik Nord GmbH", objektleitung: "vogel", monateZurueck: 12,
    positionen: leistungen(
      ["aufzug", { fristVorMonaten: -2, ...NICHT_VERGEBEN }], ["bma", { offen: true, fristVorMonaten: 1 }], ["sprinkler", { offen: true, fristVorMonaten: 2 }], ["rwa", { fristVorMonaten: -5, ...NICHT_VERGEBEN }],
      ["dguv", { offen: true, fristVorMonaten: 1 }], "usv", ["rlt", { anlage: "RLT-Anlage Labor" }], ["trinkwasser", { offen: true, fristVorMonaten: 1 }],
    ),
    maengel: [{ posNr: "2.1", beschreibung: "Brandmeldezentrale: Akkus unter Sollkapazität, Zentrale nachrüsten", kategorie: "erheblicher Mangel", stufe: "freigabe", seitTagen: 26, fristInTagen: 30, angebotEur: 7900 }],
  },
  {
    bereich: "darmstadt", name: "Berufsschulzentrum Bürgerpark", slug: "berufsschulzentrum",
    adresse: "Schulstraße 18, 64289 Darmstadt", auftraggeber: "Schulträger Darmstadt", objektleitung: "braun", monateZurueck: 12,
    positionen: leistungen("aufzug", ["bma", { offen: true, fristVorMonaten: 1 }], ["tueren", { fristVorMonaten: -3, ...NICHT_VERGEBEN }], "notlicht", "blitz", "heizung", "trinkwasser"),
    maengel: [{ posNr: "2.1", beschreibung: "Handfeuermelder Werkstatt 2 ohne Scheibe", kategorie: "geringer Mangel", stufe: "freimeldung", seitTagen: 60, fristInTagen: 5, angebotEur: 160 }],
  },
  {
    bereich: "darmstadt", name: "Rechenzentrum Weiterstadt", slug: "rechenzentrum-weiterstadt",
    adresse: "Datenstraße 2, 64331 Weiterstadt", auftraggeber: "Südhessen Data GmbH", objektleitung: "petrovic", monateZurueck: 12,
    positionen: leistungen("bma", "usv", "nea", "blitz", "kaelte", ["rlt", { anlage: "RLT-Anlage Serverräume" }]),
  },
  {
    bereich: "darmstadt", name: "Bürohaus Rheinstraße", slug: "rheinstrasse",
    adresse: "Rheinstraße 210, 64295 Darmstadt", auftraggeber: "Rheinstraße Objekt KG", objektleitung: "roth", monateZurueck: 11,
    positionen: leistungen("aufzug", "loescher", "bma", "dguv", "heizung", ["tor", { anlage: "Rolltor Tiefgarage" }]),
  },
  {
    bereich: "darmstadt", name: "Produktionshalle Griesheim", slug: "griesheim",
    adresse: "Werkring 11, 64347 Griesheim", auftraggeber: "Feinwerk Griesheim GmbH", objektleitung: "winkler", monateZurueck: 10,
    positionen: leistungen("sprinkler", "loescher", "dguv", ["tor", { anlage: "Hallentore (6 Stück)" }], "heizung"),
  },
  {
    bereich: "darmstadt", name: "Sporthalle Arheilgen", slug: "arheilgen",
    adresse: "Am Sportfeld 1, 64291 Darmstadt", auftraggeber: "Sportstätten Arheilgen e. V.", objektleitung: "albrecht", monateZurueck: 9,
    positionen: leistungen("rwa", "notlicht", ["rlt", { anlage: "RLT-Anlage Halle" }], "trinkwasser"),
  },

  // Ab hier die übrigen Bereiche. Neue Objekte immer hinten anfügen: Der Seed zieht eine feste Zufallsfolge
  // der Reihe nach, so bleiben die Daten der Objekte davor (und damit Frankfurt und die Produkttests) gleich.

  // Bereich Wiesbaden (Zugänge): beide im Plan
  {
    bereich: "wiesbaden", name: "Hotel Nerotal", slug: "nerotal",
    adresse: "Nerotal 18, 65193 Wiesbaden", auftraggeber: "Nerotal Hotel GmbH", objektleitung: "hoffmann", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "loescher", "notlicht", ["rlt", { anlage: "RLT-Anlage Küche" }], "heizung", "trinkwasser"),
  },
  {
    bereich: "wiesbaden", name: "Verwaltungszentrum Dotzheim", slug: "dotzheim",
    adresse: "Dotzheimer Straße 140, 65197 Wiesbaden", auftraggeber: "Dotzheim Immobilien KG", objektleitung: "richter", monateZurueck: 11,
    positionen: leistungen("aufzug", ["aufzugHp", { letzteVorMonaten: 6 }], "bma", "tueren", "dguv", "heizung", "blitz"),
  },

  // Bereich Mainz: läuft, ein Objekt zum Beobachten (Vergabe offen)
  {
    bereich: "mainz", name: "Verwaltungsgebäude Neustadt", slug: "neustadt",
    adresse: "Kaiserstraße 26, 55116 Mainz", auftraggeber: "Rheinhessen Verwaltungs GmbH", objektleitung: "schmitt", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", "bma", "rwa", ["notlicht", { offen: true, fristVorMonaten: 1 }], "dguv", "heizung", "blitz"),
  },
  {
    bereich: "mainz", name: "Bürohaus Zollhafen", slug: "zollhafen",
    adresse: "Hafenallee 4, 55118 Mainz", auftraggeber: "Zollhafen Office KG", objektleitung: "weber", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "tueren", ["rlt", { anlage: "RLT-Anlage Büro" }], "kaelte", "trinkwasser", ["tor", { anlage: "Rolltor Tiefgarage" }]),
    maengel: [{ posNr: "1.1", beschreibung: "Schachtbeleuchtung defekt, Leuchten tauschen", kategorie: "geringer Mangel", stufe: "nachpruefung", seitTagen: 70, fristInTagen: -20, angebotEur: 380 }],
  },
  {
    bereich: "mainz", name: "Studierendenwohnheim Bretzenheim", slug: "bretzenheim",
    adresse: "Am Wiesenhang 12, 55128 Mainz", auftraggeber: "Studentisches Wohnen Mainz e. V.", objektleitung: "kaya", monateZurueck: 10,
    positionen: leistungen(
      "aufzug", ["rwa", { fristVorMonaten: -2, ...NICHT_VERGEBEN }], "loescher", "notlicht", ["heizung", { offen: true, fristVorMonaten: 1 }], "trinkwasser",
      "hebeanlage",
    ),
  },
  {
    bereich: "mainz", name: "Ärztezentrum Hechtsheim", slug: "hechtsheim",
    adresse: "Rheinhessenstraße 8, 55129 Mainz", auftraggeber: "MVZ Hechtsheim GmbH", objektleitung: "schulz", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "notlicht", "nea", "usv", ["rlt", { anlage: "RLT-Anlage Praxen" }], "trinkwasser"),
  },
  {
    bereich: "mainz", name: "Logistikhalle Mombach", slug: "mombach",
    adresse: "Industriestraße 70, 55120 Mainz", auftraggeber: "Rheinlog Mombach GmbH", objektleitung: "zimmermann", monateZurueck: 12,
    positionen: leistungen("sprinkler", "sprinklerSv", "bma", "loescher", ["tor", { anlage: "Sektionaltore Verladung (10 Stück)" }], "heizung"),
    maengel: [{ posNr: "1.1", beschreibung: "Sprinklerköpfe im Hochregal teilweise verschmutzt", kategorie: "geringer Mangel", stufe: "gemeldet", seitTagen: 3, fristInTagen: 60 }],
  },
  {
    bereich: "mainz", name: "Schulzentrum Oberstadt", slug: "oberstadt",
    adresse: "Lindenallee 21, 55131 Mainz", auftraggeber: "Schulträger Mainz", objektleitung: "krueger", monateZurueck: 11,
    positionen: leistungen("bma", "rwa", "tueren", "notlicht", "blitz", "heizung", "trinkwasser"),
  },
  {
    bereich: "mainz", name: "Parkhaus Rheinufer", slug: "parkhaus-rheinufer",
    adresse: "Uferweg 5, 55116 Mainz", auftraggeber: "Rheinufer Parken GmbH", objektleitung: "hartwig", monateZurueck: 9,
    positionen: leistungen(["aufzug", { anlage: "Personenaufzug Treppenhaus" }], "rwa", "notlicht", "nea", ["tor", { anlage: "Rolltor Einfahrt" }]),
  },

  // Bereich Offenbach: das Sorgenkind, zwei Objekte zum Eingreifen, zwei zum Beobachten
  {
    bereich: "offenbach", name: "Bürohaus Kaiserlei", slug: "kaiserlei",
    adresse: "Strahlenbergerstraße 30, 63067 Offenbach am Main", auftraggeber: "Kaiserlei Office GmbH", objektleitung: "arslan", monateZurueck: 12,
    positionen: leistungen(
      "aufzug", ["aufzugHp", { offen: true, fristVorMonaten: 2 }], ["bma", { offen: true, fristVorMonaten: 1 }], "rwa", "notlicht",
      ["rlt", { anlage: "RLT-Anlage Büro", offen: true, fristVorMonaten: 2 }], "kaelte", "trinkwasser",
    ),
    maengel: [{ posNr: "1.1", beschreibung: "Aufzugssteuerung modernisieren, Ersatzteile nicht mehr lieferbar", kategorie: "erheblicher Mangel", stufe: "freigabe", seitTagen: 12, fristInTagen: 120, angebotEur: 18500 }],
  },
  {
    bereich: "offenbach", name: "Wohn- und Geschäftshaus Hafeninsel", slug: "hafeninsel",
    adresse: "Hafeninsel 9, 63067 Offenbach am Main", auftraggeber: "Hafeninsel Wohnbau eG", objektleitung: "lang", monateZurueck: 11,
    positionen: leistungen(
      "aufzug", ["bma", { offen: true, fristVorMonaten: 1 }], ["rwa", { offen: true, fristVorMonaten: 3 }], "heizung", "trinkwasser",
      ["hebeanlage", { offen: true, fristVorMonaten: 2 }],
    ),
    maengel: [{ posNr: "2.1", beschreibung: "Zwei Rauchmelder im Treppenhaus B ohne Funktion", kategorie: "erheblicher Mangel", stufe: "gemeldet", seitTagen: 6, fristInTagen: 30 }],
  },
  {
    bereich: "offenbach", name: "Produktionsgebäude Bieber", slug: "bieber",
    adresse: "Gewerbering 14, 63073 Offenbach am Main", auftraggeber: "Bieber Druck GmbH", objektleitung: "schaefer", monateZurueck: 12,
    positionen: leistungen(["sprinkler", { offen: true, fristVorMonaten: 2 }], "loescher", ["dguv", { offen: true, fristVorMonaten: 3 }], ["tor", { anlage: "Rolltore Lager (4 Stück)" }], ["heizung", { offen: true, fristVorMonaten: 1 }], "usv"),
    maengel: [{ posNr: "1.1", beschreibung: "Sprinklerpumpe verliert Druck, Rückschlagventil tauschen", kategorie: "erheblicher Mangel", stufe: "angebot", seitTagen: 30, fristInTagen: -5 }],
  },
  {
    bereich: "offenbach", name: "Seniorenzentrum Rosenhöhe", slug: "rosenhoehe",
    adresse: "Am Rosenhang 5, 63071 Offenbach am Main", auftraggeber: "Pflegewerk Rosenhöhe gGmbH", objektleitung: "jung", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "rwa", "notlicht", "nea", "trinkwasser", "hebeanlage"),
    prueffall: {
      tage: 12, nu: 1, dateiname: "Wartungsbericht_Brandschutz_Rosenhoehe.txt",
      text: ["Wartungsbericht Brandschutztechnik", "Objekt: Seniorenzentrum Rosenhöhe", "Wartung und Funktionsprüfung", "Prüfdatum: {datum}", "Prüfer: Herr Yilmaz", "Ergebnis: ohne Befund.", "Unterschrift: Herr Yilmaz"],
    },
  },
  {
    bereich: "offenbach", name: "Gesamtschule Buchhügel", slug: "buchhuegel",
    adresse: "Am Buchhügel 40, 63075 Offenbach am Main", auftraggeber: "Schulträger Offenbach", objektleitung: "hahn", monateZurueck: 12,
    positionen: leistungen("bma", "rwa", "tueren", "notlicht", "blitz", "heizung"),
  },
  {
    bereich: "offenbach", name: "Hotel am Mainufer", slug: "hotel-mainufer",
    adresse: "Mainstraße 101, 63065 Offenbach am Main", auftraggeber: "Mainufer Hotel GmbH", objektleitung: "popescu", monateZurueck: 10,
    positionen: leistungen("aufzug", "bma", "loescher", "notlicht", ["rlt", { anlage: "RLT-Anlage Küche", offen: true, fristVorMonaten: 1 }], "heizung", "trinkwasser"),
  },

  // Bereich Hanau: läuft, ein frischer Prüffall
  {
    bereich: "hanau", name: "Technikum Großauheim", slug: "grossauheim",
    adresse: "Auheimer Weg 3, 63457 Hanau", auftraggeber: "Technikum Hanau GmbH", objektleitung: "bauer", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "sprinkler", "sprinklerSv", "dguv", "usv", "nea", ["rlt", { anlage: "RLT-Anlage Labor" }]),
  },
  {
    bereich: "hanau", name: "Einkaufspassage am Markt", slug: "passage-am-markt",
    adresse: "Am Markt 14, 63450 Hanau", auftraggeber: "Passage am Markt KG", objektleitung: "franke", monateZurueck: 12,
    positionen: leistungen("rolltreppe", ["aufzug", { anlage: "Panoramaaufzug" }], "bma", "rwa", "sprinkler", ["rlt", { anlage: "RLT-Anlage Passage" }], "kaelte"),
    maengel: [{ posNr: "1.1", beschreibung: "Kammplatten der Fahrtreppe 1 beschädigt, tauschen", kategorie: "geringer Mangel", stufe: "beauftragt", seitTagen: 20, fristInTagen: 15, angebotEur: 2100 }],
  },
  {
    bereich: "hanau", name: "Wohnanlage Lamboy", slug: "lamboy",
    adresse: "Am Lamboywald 7, 63452 Hanau", auftraggeber: "Wohnbau Main-Kinzig eG", objektleitung: "moeller", monateZurueck: 11,
    positionen: leistungen("aufzug", "rwa", "heizung", "trinkwasser", "hebeanlage", ["tor", { anlage: "Garagentor Tiefgarage" }]),
  },
  {
    bereich: "hanau", name: "Verwaltungsgebäude Steinheim", slug: "steinheim",
    adresse: "Ludwigstraße 50, 63456 Hanau", auftraggeber: "Steinheimer Verwaltungs GmbH", objektleitung: "kuehn", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", ["bma", { offen: true, fristVorMonaten: 1 }], "tueren", "notlicht", "dguv", ["heizung", { offen: true, fristVorMonaten: 1 }]),
    prueffall: {
      tage: 3, nu: 0, dateiname: "Bericht_Aufzug_Steinheim.txt",
      text: ["Bericht Aufzugsanlage", "Objekt: Verwaltungsgebäude Steinheim", "Sichtprüfung und Funktionskontrolle der Aufzugsanlage", "Prüfdatum: {datum}", "Prüfer: Frau Becker", "Ergebnis: Anlage betriebsbereit.", "Unterschrift: Frau Becker"],
    },
  },
  {
    bereich: "hanau", name: "Logistikzentrum Erlensee", slug: "erlensee",
    adresse: "Am Fliegerhorst 9, 63526 Erlensee", auftraggeber: "Main-Kinzig Logistik GmbH", objektleitung: "schreiber", monateZurueck: 12,
    positionen: leistungen("sprinkler", "sprinklerSv", "bma", "loescher", ["tor", { anlage: "Sektionaltore Verladung (18 Stück)" }], "hebeanlage", "heizung"),
  },
  {
    bereich: "hanau", name: "Ärztehaus Kesselstadt", slug: "kesselstadt",
    adresse: "Kesselstädter Straße 22, 63454 Hanau", auftraggeber: "Gesundheitszentrum Kesselstadt GbR", objektleitung: "lehmann", monateZurueck: 10,
    positionen: leistungen("aufzug", "loescher", "dguv", ["rlt", { anlage: "RLT-Anlage Praxen" }], "trinkwasser", "notlicht"),
  },

  // Bereich Bad Homburg: der Musterbereich, alles im Plan
  {
    bereich: "bad-homburg", name: "Hotel am Kurpark", slug: "hotel-am-kurpark",
    adresse: "Am Kurpark 4, 61348 Bad Homburg v. d. Höhe", auftraggeber: "Kurpark Hotelbetriebs GmbH", objektleitung: "kowalski", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "loescher", "notlicht", ["rlt", { anlage: "RLT-Anlage Wellness" }], "heizung", "trinkwasser"),
  },
  {
    bereich: "bad-homburg", name: "Bürohaus Seedamm", slug: "seedamm",
    adresse: "Seedammweg 44, 61352 Bad Homburg v. d. Höhe", auftraggeber: "Taunus Office Invest KG", objektleitung: "busch", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", "bma", "rwa", "notlicht", "dguv", ["rlt", { anlage: "RLT-Anlage Büro" }], "kaelte", "heizung"),
    maengel: [{ posNr: "1.1", beschreibung: "Türlichtgitter Aufzug 2 löst verzögert aus", kategorie: "geringer Mangel", stufe: "behoben", seitTagen: 25, fristInTagen: 10, angebotEur: 650 }],
  },
  {
    bereich: "bad-homburg", name: "Laborgebäude Ober-Eschbach", slug: "ober-eschbach",
    adresse: "Im Gewerbegebiet 6, 61352 Bad Homburg v. d. Höhe", auftraggeber: "Taunus Biotech GmbH", objektleitung: "engel", monateZurueck: 12,
    positionen: leistungen("bma", "usv", "nea", ["rlt", { anlage: "RLT-Anlage Labor" }], "kaelte", "dguv", "trinkwasser"),
  },
  {
    bereich: "bad-homburg", name: "Rehaklinik Dornholzhausen", slug: "dornholzhausen",
    adresse: "Tannenwaldweg 12, 61350 Bad Homburg v. d. Höhe", auftraggeber: "Reha Taunus gGmbH", objektleitung: "peters", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", "bma", "rwa", "notlicht", ["nea", { offen: true, fristVorMonaten: 1 }], "trinkwasser", "hebeanlage"),
  },
  {
    bereich: "bad-homburg", name: "Schulzentrum Kirdorf", slug: "kirdorf",
    adresse: "Am Kirdorfer Feld 20, 61350 Bad Homburg v. d. Höhe", auftraggeber: "Schulträger Hochtaunus", objektleitung: "horn", monateZurueck: 11,
    positionen: leistungen("bma", "tueren", "notlicht", "blitz", "heizung", "trinkwasser"),
  },
  {
    bereich: "bad-homburg", name: "Wohnpark Gonzenheim", slug: "gonzenheim",
    adresse: "Am Gonzenheimer Feld 8, 61352 Bad Homburg v. d. Höhe", auftraggeber: "Wohnpark Taunusblick eG", objektleitung: "sauer", monateZurueck: 10,
    positionen: leistungen("aufzug", "rwa", "heizung", "trinkwasser", ["tor", { anlage: "Garagentor Tiefgarage" }]),
  },
  {
    bereich: "bad-homburg", name: "Rechenzentrum Friedrichsdorf", slug: "rechenzentrum-friedrichsdorf",
    adresse: "Industriestraße 15, 61381 Friedrichsdorf", auftraggeber: "Taunus Data GmbH", objektleitung: "brandt", monateZurueck: 12,
    positionen: leistungen("bma", "usv", "nea", "blitz", "kaelte", ["rlt", { anlage: "RLT-Anlage Serverräume" }]),
  },

  // Bereich Rüsselsheim: ein Objekt zum Eingreifen (Quote), eines zum Beobachten (Vergabe offen)
  {
    bereich: "ruesselsheim", name: "Entwicklungszentrum Hasengrund", slug: "hasengrund",
    adresse: "Hasengrundweg 3, 65428 Rüsselsheim am Main", auftraggeber: "Mainspitze Engineering GmbH", objektleitung: "krause", monateZurueck: 12,
    positionen: leistungen(
      "aufzug", ["bma", { offen: true, fristVorMonaten: 1 }], ["rwa", { offen: true, fristVorMonaten: 2 }], "notlicht", ["usv", { offen: true, fristVorMonaten: 1 }],
      ["rlt", { anlage: "RLT-Anlage Werkstatt", offen: true, fristVorMonaten: 1 }], "kaelte",
    ),
    maengel: [{ posNr: "3.1", beschreibung: "Sicherheitsleuchten im UG ohne Funktion, Akkus defekt", kategorie: "erheblicher Mangel", stufe: "angebot", seitTagen: 15, fristInTagen: 10 }],
  },
  {
    bereich: "ruesselsheim", name: "Bürohaus Bahnhofsplatz", slug: "bahnhofsplatz",
    adresse: "Bahnhofsplatz 6, 65428 Rüsselsheim am Main", auftraggeber: "Rüsselsheim Office KG", objektleitung: "oezdemir", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", "bma", "notlicht", "dguv", "heizung"),
  },
  {
    bereich: "ruesselsheim", name: "Veranstaltungshalle Mainufer", slug: "veranstaltungshalle",
    adresse: "Am Treidelpfad 2, 65428 Rüsselsheim am Main", auftraggeber: "Mainufer Events GmbH", objektleitung: "hein", monateZurueck: 11,
    positionen: leistungen(
      ["bma", { offen: true, fristVorMonaten: 1 }], ["rwa", { fristVorMonaten: -3, ...NICHT_VERGEBEN }], "sprinkler", "tueren", "notlicht",
      ["rlt", { anlage: "RLT-Anlage Halle", offen: true, fristVorMonaten: 2 }], "nea",
    ),
  },
  {
    bereich: "ruesselsheim", name: "Wohnanlage Berliner Ring", slug: "berliner-ring",
    adresse: "Berliner Ring 40, 65428 Rüsselsheim am Main", auftraggeber: "Wohnbau Mainspitze eG", objektleitung: "seidel", monateZurueck: 10,
    positionen: leistungen("aufzug", "rwa", "heizung", "trinkwasser", "hebeanlage"),
  },
  {
    bereich: "ruesselsheim", name: "Logistikzentrum Raunheim", slug: "raunheim",
    adresse: "Kelsterbacher Straße 30, 65479 Raunheim", auftraggeber: "Main Cargo Raunheim GmbH", objektleitung: "graf", monateZurueck: 12,
    positionen: leistungen("sprinkler", "sprinklerSv", "bma", "loescher", ["tor", { anlage: "Sektionaltore Verladung (22 Stück)" }], ["heizung", { offen: true, fristVorMonaten: 1 }], "usv"),
  },
  {
    bereich: "ruesselsheim", name: "Grundschule Königstädten", slug: "koenigstaedten",
    adresse: "Schulstraße 3, 65428 Rüsselsheim am Main", auftraggeber: "Schulträger Groß-Gerau", objektleitung: "ludwig", monateZurueck: 12,
    positionen: leistungen("bma", "rwa", "notlicht", "blitz", "heizung", "trinkwasser"),
  },

  // Bereich Aschaffenburg: holt auf, zwei Objekte zum Beobachten
  {
    bereich: "aschaffenburg", name: "Bürohaus Frohsinnstraße", slug: "frohsinnstrasse",
    adresse: "Frohsinnstraße 20, 63739 Aschaffenburg", auftraggeber: "Untermain Office GmbH", objektleitung: "markovic", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", "bma", "rwa", "notlicht", "dguv", ["rlt", { anlage: "RLT-Anlage Büro" }], "heizung"),
  },
  {
    bereich: "aschaffenburg", name: "Fachmarktzentrum Nilkheim", slug: "nilkheim",
    adresse: "Nilkheimer Weg 4, 63741 Aschaffenburg", auftraggeber: "Fachmarkt Nilkheim KG", objektleitung: "kaiser", monateZurueck: 12,
    positionen: leistungen(["bma", { offen: true, fristVorMonaten: 1 }], ["rwa", { offen: true, fristVorMonaten: 2 }], "sprinkler", "loescher", ["rlt", { anlage: "RLT-Anlage Verkaufsfläche" }], "kaelte"),
    maengel: [{ posNr: "2.2", beschreibung: "Kältemittelverlust am Verflüssiger, Leck orten und abdichten", kategorie: "erheblicher Mangel", stufe: "beauftragt", seitTagen: 28, fristInTagen: 12, angebotEur: 3400 }],
  },
  {
    bereich: "aschaffenburg", name: "Ärztezentrum Damm", slug: "damm",
    adresse: "Müllerstraße 9, 63741 Aschaffenburg", auftraggeber: "Ärztezentrum Damm GbR", objektleitung: "haas", monateZurueck: 11,
    positionen: leistungen("aufzug", "loescher", "dguv", "notlicht", ["rlt", { anlage: "RLT-Anlage Praxen" }], "trinkwasser"),
  },
  {
    bereich: "aschaffenburg", name: "Logistikhalle Stockstadt", slug: "stockstadt",
    adresse: "Hafenstraße 18, 63811 Stockstadt am Main", auftraggeber: "Untermain Logistik GmbH", objektleitung: "pohl", monateZurueck: 12,
    positionen: leistungen(
      "sprinkler", "sprinklerSv", ["bma", { offen: true, fristVorMonaten: 1 }], "loescher", ["tor", { anlage: "Sektionaltore Verladung (12 Stück)" }],
      ["heizung", { offen: true, fristVorMonaten: 1 }],
    ),
  },
  {
    bereich: "aschaffenburg", name: "Wohnheim Würzburger Straße", slug: "wuerzburger-strasse",
    adresse: "Würzburger Straße 70, 63743 Aschaffenburg", auftraggeber: "Wohnheime Untermain e. V.", objektleitung: "schuetz", monateZurueck: 10,
    positionen: leistungen("aufzug", "rwa", "loescher", "notlicht", "heizung", "trinkwasser"),
  },
  {
    bereich: "aschaffenburg", name: "Berufsschulzentrum Leider", slug: "leider",
    adresse: "Am Floßhafen 2, 63741 Aschaffenburg", auftraggeber: "Schulträger Aschaffenburg", objektleitung: "kern", monateZurueck: 12,
    positionen: leistungen("aufzug", "bma", "tueren", "notlicht", "blitz", "heizung", "trinkwasser"),
  },

  // Bereich Friedberg: ein Objekt zum Eingreifen, zwei zum Beobachten
  {
    bereich: "friedberg", name: "Verwaltungsgebäude Burgfeld", slug: "burgfeld",
    adresse: "Homburger Straße 17, 61169 Friedberg (Hessen)", auftraggeber: "Wetterau Verwaltungs GmbH", objektleitung: "vogt", monateZurueck: 12,
    positionen: leistungen("aufzug", "aufzugHp", "bma", "tueren", "notlicht", ["blitz", { offen: true, fristVorMonaten: 1 }], ["heizung", { offen: true, fristVorMonaten: 1 }]),
    maengel: [{ posNr: "2.1", beschreibung: "Brandmeldezentrale ersetzen, Ersatzteile nicht mehr lieferbar", kategorie: "erheblicher Mangel", stufe: "freigabe", seitTagen: 9, fristInTagen: 180, angebotEur: 12800 }],
  },
  {
    bereich: "friedberg", name: "Gewerbepark Bad Nauheim", slug: "gewerbepark-bad-nauheim",
    adresse: "Industriestraße 9, 61231 Bad Nauheim", auftraggeber: "Wetterau Gewerbepark KG", objektleitung: "ernst", monateZurueck: 12,
    positionen: leistungen("bma", "sprinkler", "loescher", "dguv", ["tor", { anlage: "Hallentore (8 Stück)" }], "heizung"),
  },
  {
    bereich: "friedberg", name: "Reha-Zentrum Bad Nauheim", slug: "reha-bad-nauheim",
    adresse: "Parkstraße 40, 61231 Bad Nauheim", auftraggeber: "Reha Wetterau gGmbH", objektleitung: "beck", monateZurueck: 12,
    positionen: leistungen("aufzug", ["aufzugHp", { fristVorMonaten: -2, ...NICHT_VERGEBEN }], "bma", "rwa", "notlicht", "nea", "trinkwasser"),
  },
  {
    bereich: "friedberg", name: "Schulzentrum am Seebach", slug: "seebach",
    adresse: "Am Seebach 3, 61169 Friedberg (Hessen)", auftraggeber: "Schulträger Wetterau", objektleitung: "frey", monateZurueck: 11,
    positionen: leistungen("bma", "rwa", "tueren", "notlicht", "blitz", "heizung", "trinkwasser"),
  },
  {
    bereich: "friedberg", name: "Wohnanlage Niddaufer", slug: "niddaufer",
    adresse: "Am Niddaufer 12, 61118 Bad Vilbel", auftraggeber: "Niddatal Wohnbau eG", objektleitung: "otto", monateZurueck: 12,
    positionen: leistungen(
      "aufzug", ["heizung", { offen: true, fristVorMonaten: 1 }], ["rwa", { offen: true, fristVorMonaten: 2 }], "trinkwasser", "hebeanlage",
      ["tor", { anlage: "Garagentor Tiefgarage" }],
    ),
    maengel: [{ posNr: "1.1", beschreibung: "Notruf der Kabine nicht auf die Leitstelle aufgeschaltet", kategorie: "erheblicher Mangel", stufe: "freimeldung", seitTagen: 40, fristInTagen: 5, angebotEur: 900 }],
  },
  {
    bereich: "friedberg", name: "Logistikzentrum Butzbach", slug: "butzbach",
    adresse: "Im Ostpark 8, 35510 Butzbach", auftraggeber: "Wetterau Logistik GmbH", objektleitung: "lindner", monateZurueck: 12,
    positionen: leistungen("sprinkler", "sprinklerSv", "bma", "loescher", ["tor", { anlage: "Sektionaltore Verladung (16 Stück)" }], "heizung"),
  },
  {
    bereich: "friedberg", name: "Fachmarktzentrum Fauerbach", slug: "fauerbach",
    adresse: "Fauerbacher Straße 90, 61169 Friedberg (Hessen)", auftraggeber: "Fauerbach Retail KG", objektleitung: "wagner", monateZurueck: 10,
    positionen: leistungen("bma", "rwa", "loescher", "notlicht", ["rlt", { anlage: "RLT-Anlage Verkaufsfläche" }], "kaelte"),
  },
];
