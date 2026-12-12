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
  uploadSeite: {
    name: 'Upload-Seite für Betriebe',
    erklaerung: 'Link für externe Firmen. Sie laden damit ohne Konto Berichte für dieses Objekt hoch und sehen keine Fristen oder Preise.',
  },
}

export const AMPEL = { gruen: 'nachgewiesen', gelb: 'jetzt beauftragen', rot: 'überfällig', grau: 'geplant' }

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
