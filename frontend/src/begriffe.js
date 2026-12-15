// Einzige Quelle für Bezeichnungen und Erklärtexte in der Oberfläche (einfache Sprache, Befund B6 aus Test 2).
// Nicht mehr verwenden: „Compliance-Score“, „Disposition“, „Konfidenz“, „Prüf-Warteschlange“.

export const BEGRIFFE = {
  nachweisquote: {
    name: 'Nachweisquote',
    erklaerung: 'Anteil der bis heute fälligen Termine, für die ein Nachweis vorliegt. 100 % heißt: nichts überfällig. Grün ab 95 %, gelb ab 80 %.',
  },
  ueberfaellig: {
    name: 'Überfällig',
    erklaerung: 'Die Frist ist abgelaufen und es liegt kein Nachweis vor. Hier droht eine Vertragsstrafe.',
  },
  jetztBeauftragen: {
    name: 'Jetzt beauftragen',
    erklaerung: 'Die Vorwarnzeit läuft und noch keine Firma bzw. Kostenstelle ist eingetragen. Jetzt vergeben, damit der Termin rechtzeitig stattfindet.',
  },
  bittePruefen: {
    name: 'Bitte prüfen',
    erklaerung: 'Berichte, die PROOFM nicht sicher einer Anlage zuordnen kann. Sie entscheiden, welcher Termin damit nachgewiesen ist.',
  },
  prueffaelle: {
    name: 'Prüffälle',
    erklaerung: 'Berichte, die Sie zuordnen müssen, weil PROOFM sich nicht sicher ist.',
  },
  vergabe: {
    name: 'Vergabe',
    erklaerung: 'Wer die Leistung ausführt: intern (eigenes Personal, mit Kostenstelle) oder extern (Nachunternehmer). Vergebene Leistungen werden nie gelb.',
  },
  vorwarnzeit: {
    name: 'Vorwarnzeit',
    erklaerung: 'So lange vor der Frist erinnert PROOFM, eine noch nicht vergebene Leistung zu beauftragen. Standard: 9 Monate.',
  },
  svPruefung: {
    name: 'SV-Prüfung',
    erklaerung: 'Prüfung durch Sachverständige oder Sachkundige (z. B. TÜV-Hauptprüfung). Die nächste Frist rechnet ab dem tatsächlichen Prüfdatum.',
  },
  equipmentNr: {
    name: 'Equipment-Nr.',
    erklaerung: 'Eindeutige Nummer der Anlage. Steht sie im Bericht, ordnet PROOFM ihn sicher zu.',
  },
  vergabeGesichert: {
    name: 'Vergabe gesichert',
    erklaerung: 'Anteil der Termine der nächsten 6 Monate, für die schon eine Firma oder eine Kostenstelle eingetragen ist. Rechnet für alle fest mit 6 Monaten, damit Objekte vergleichbar sind.',
  },
  uploadSeite: {
    name: 'Upload-Seite für Betriebe',
    erklaerung: 'Link für externe Firmen. Jede Firma meldet sich dort mit ihrem eigenen Zugangscode an, den Sie unter Nachweise › Upload-Seite für Betriebe erzeugen und sperren. Firmen sehen keine Fristen oder Preise.',
  },
}

// Die drei Oberflächen (Subdomains) und ihre Rollen
export const ROLLE = { objekt: 'Objektleitung', bereich: 'Bereichsleitung', niederlassung: 'Niederlassungsleitung' }

// Stand eines Objekts in den Cockpits (Regel in backend/controller/lib/kennzahlen.js)
export const STAND = {
  ohne_plan: ['chip--grau', '○ ohne Plan'],
  eingreifen: ['chip--rot', '✕ eingreifen'],
  beobachten: ['chip--gelb', '! beobachten'],
  im_plan: ['chip--gruen', '✓ im Plan'],
}
// Gründe, aus denen ein Bereich die Aufmerksamkeit der Niederlassung braucht (backend/controller/lib/kennzahlen.js,
// bereichGruende). Fristen: ENTSCHEIDUNG_TAGE = 14, DAUER_MONATE = 3, Altersgrenze SV 90 Tage.
export const ENTSCHEIDUNG_TAGE = 14
export function grundText(grund, b) {
  const z = b.zustaendigkeit || {}
  switch (grund) {
    case 'quote': return `Nachweisquote unter ${b.ziele?.eingreifenUnter ?? 80} %`
    case 'dauer': return `Nachweisquote an ${b.unter?.unterZiel} von ${b.unter?.monate ?? 6} Monatsenden unter Ziel`
    case 'sv': return `SV-Prüfung länger als 90 Tage überfällig`
    case 'entscheidung': return `Entscheidung länger als ${ENTSCHEIDUNG_TAGE} Tage offen`
    case 'zustaendigkeit':
      return [z.ohneBereichsleitung && 'ohne Bereichsleitung', z.ohneObjektleitung > 0 && `${z.ohneObjektleitung} ${z.ohneObjektleitung === 1 ? 'Objekt' : 'Objekte'} ohne Objektleitung`, z.ohnePlan > 0 && `${z.ohnePlan} ${z.ohnePlan === 1 ? 'Objekt' : 'Objekte'} ohne Plan`].filter(Boolean).join(', ')
    default: return grund
  }
}
export const aufmerksamkeitRegel = `Ein Bereich braucht Ihre Aufmerksamkeit, wenn seine Nachweisquote unter der Eingreifgrenze liegt oder an mindestens 3 der letzten 6 Monatsenden unter dem Ziel lag, eine SV-Prüfung länger als 90 Tage überfällig ist, eine Freigabe oder ein Prüffall länger als ${ENTSCHEIDUNG_TAGE} Tage offen ist oder die Zuständigkeit ungeklärt ist (Bereich ohne Bereichsleitung, Objekt ohne Objektleitung oder ohne Plan).`

export const standRegel = (grenze) =>
  `Eingreifen: SV-Prüfung überfällig oder Nachweisquote unter ${grenze} %. Beobachten: Wartung überfällig, Vergabe der nächsten 6 Monate offen oder Prüffall offen. Ohne Plan: noch kein LV eingelesen, es gibt keine Termine. Sonst im Plan.`

// Statuskette eines Mangels; die Reihenfolge ist fest (backend/controller/lib/mangelStatus.js)
export const MANGEL_STUFEN = [
  ['gemeldet', 'Gemeldet'],
  ['angebot', 'Angebot angefordert'],
  ['freigabe', 'Freigabe'],
  ['beauftragt', 'Beauftragt'],
  ['behoben', 'Behoben'],
  ['freimeldung', 'Freimeldung'],
  ['nachpruefung', 'Nachprüfung'],
]
export const mangelStatusText = (status) => (status === 'nachpruefung' ? 'abgeschlossen' : Object.fromEntries(MANGEL_STUFEN)[status])

// Pflichtangaben eines Berichts, die fehlen. null = Bericht nicht lesbar, also keine Aussage
export function fehlendeAngaben(p) {
  if (!p || p.vollstaendig === null) return null
  return [['pruefer', 'Prüfer'], ['datum', 'Prüfdatum'], ['unterschrift', 'Unterschrift'], ['messgeraet', 'Messgerät mit Kalibrierung']]
    .filter(([k]) => !p[k].ok)
    .map(([, name]) => name)
}

export const AMPEL = { gruen: 'nachgewiesen', gelb: 'jetzt beauftragen', rot: 'überfällig', blau: 'beauftragt', grau: 'in Zukunft' }

export const ART = { wartung: 'Wartung', sv_pruefung: 'SV-Prüfung', sonstiges: 'Sonstige Leistung' }

export const ZUORDNUNG = {
  auto: ['chip--gruen', 'sicher, automatisch'],
  manuell: ['chip--blau', 'bestätigt'],
  pruefen: ['chip--gelb', 'bitte prüfen'],
  offen: ['', 'offen'],
}

// Wie gut ein Vorschlag passt, in Worten statt als Zahl
export function passtText(score) {
  if (score >= 0.8) return 'passt sicher'
  if (score >= 0.5) return 'passt gut'
  return 'passt teilweise'
}

export const vergabeText = (t) =>
  t.verantwortung === 'extern' ? t.nachunternehmer_firma || 'extern, noch keine Firma' : t.kostenstelle ? `intern, ${t.kostenstelle}` : 'intern, keine Kostenstelle'
