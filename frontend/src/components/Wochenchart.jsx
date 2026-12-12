import { useState } from 'react'
import '../pages/Dashboard.css'

// Ein-Serien-Balkendiagramm der letzten 8 Kalenderwochen (fehlende Wochen = 0)
export default function Wochenchart({ wochen }) {
  const [hover, setHover] = useState(null)
  const daten = letzteWochen(8).map((w) => {
    const eintrag = wochen.find((x) => x.woche === w.schluessel)
    return { ...w, automatisch: eintrag?.automatisch || 0, gesamt: eintrag?.gesamt || 0 }
  })
  const max = Math.max(1, ...daten.map((d) => d.automatisch))

  return (
    <div className="wochenchart" role="img" aria-label="Automatisch zugeordnete Nachweise je Kalenderwoche">
      <div className="wochenchart__flaeche">
        {daten.map((d, i) => (
          <div
            key={d.schluessel}
            className="wochenchart__spalte"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            {hover === i && (
              <div className="wochenchart__tooltip">
                <strong>Woche {d.kw}</strong>
                <div>{d.automatisch} automatisch</div>
                <div className="leise">{d.gesamt} Protokolle gesamt</div>
              </div>
            )}
            {i === daten.length - 1 && <div className="wochenchart__wert">{d.automatisch}</div>}
            <div
              className="wochenchart__balken"
              style={{ height: `${(d.automatisch / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="wochenchart__achse">
        {daten.map((d) => <span key={d.schluessel}>W{d.kw}</span>)}
      </div>
    </div>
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
    ergebnis.push({ schluessel: `${d.getFullYear()}-W${String(woche).padStart(2, '0')}`, kw: woche })
  }
  return ergebnis
}

