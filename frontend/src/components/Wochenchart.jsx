import { Monatssaeulen } from './Diagramme'

// Eingegangene Berichte der letzten 8 Kalenderwochen: ohne Rückfrage zugeordnet und übrige (fehlende Wochen = 0).
// Gleiche Säulenform wie die Monatsdiagramme, mit Tooltip, Tastatur und Tabellenansicht.
const SEGMENTE = [
  { schluessel: 'auto', name: 'Ohne Rückfrage zugeordnet', klasse: 'auto' },
  { schluessel: 'rest', name: 'Von Hand zugeordnet oder zu prüfen', klasse: 'rest' },
]

export const wochenAus = (wochen) =>
  letzteWochen(8).map((w) => {
    const eintrag = wochen.find((x) => x.woche === w.schluessel)
    const auto = eintrag?.automatisch || 0
    return { monat: w.schluessel, kw: w.kw, jahr: w.jahr, auto, rest: (eintrag?.gesamt || 0) - auto }
  })

export default function Wochenchart({ wochen }) {
  return (
    <Monatssaeulen
      monate={wochen}
      segmente={SEGMENTE}
      kopf="Kalenderwoche"
      titel={(w) => `Kalenderwoche ${w.kw}/${w.jahr}`}
      achse={(w) => `KW ${w.kw}`}
      spalte={{ titel: 'Ohne Rückfrage', wert: (w) => (w.auto + w.rest ? `${Math.round((w.auto / (w.auto + w.rest)) * 100)} %` : '–') }}
      leer="In den letzten 8 Wochen ist kein Bericht eingegangen."
    />
  )
}

// Wochenschlüssel passend zu SQLite strftime('%Y-W%W') (Woche beginnt Montag, Woche 00 vor dem ersten Montag)
function letzteWochen(anzahl) {
  const ergebnis = []
  const heute = new Date()
  for (let i = anzahl - 1; i >= 0; i--) {
    const d = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - i * 7)
    const jahresanfang = new Date(d.getFullYear(), 0, 1)
    const tagImJahr = Math.floor((d - jahresanfang) / 86400000)
    const wochentagJan1 = (jahresanfang.getDay() + 6) % 7
    const ersterMontag = (7 - wochentagJan1) % 7
    const woche = Math.floor((tagImJahr + 7 - ersterMontag) / 7)
    ergebnis.push({ schluessel: `${d.getFullYear()}-W${String(woche).padStart(2, '0')}`, kw: woche, jahr: d.getFullYear() })
  }
  return ergebnis
}
