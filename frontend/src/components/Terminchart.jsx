import { useState } from 'react'
import { monatsname } from '../api'
import './Terminchart.css'

// Gestapelte Säulen: offene Termine der nächsten 12 Monate je Monat nach Stand.
// Stand ist ein Status (keine Kategorie): grün = beauftragt, gelb + Schraffur = jetzt beauftragen,
// grau = noch nicht vergeben, Vorwarnzeit noch nicht erreicht. Schraffur, feste Stapelreihenfolge,
// Legende, Tooltip und die Listenansicht tragen die Unterscheidung zusätzlich zur Farbe.
const STAND = [
  ['beauftragt', 'beauftragt'],
  ['jetzt', 'jetzt beauftragen'],
  ['spaeter', 'noch nicht vergeben, Vorwarnzeit noch nicht erreicht'],
]

export function standVon(t) {
  if (t.vergeben) return 'beauftragt'
  return t.ampel === 'gelb' ? 'jetzt' : 'spaeter'
}

export default function Terminchart({ termine, heute, vorwarnungMonate }) {
  const [hover, setHover] = useState(null)
  const start = new Date(heute.getFullYear(), heute.getMonth(), 1)
  const monate = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const daten = monate.map((m) => {
    const imMonat = termine.filter((t) => t.faellig_am.slice(0, 7) === m)
    const zahl = Object.fromEntries(STAND.map(([s]) => [s, imMonat.filter((t) => standVon(t) === s).length]))
    return { monat: m, ...zahl, summe: imMonat.length }
  })
  const max = Math.max(2, ...daten.map((d) => d.summe))
  const schritt = max > 10 ? 5 : max > 5 ? 2 : 1
  const oben = Math.ceil(max / schritt) * schritt
  const ticks = []
  for (let v = 0; v <= oben; v += schritt) ticks.push(v)
  // Ende der Vorwarnzeit als Markierung (nur wenn sie innerhalb der 12 Monate liegt)
  const markeIndex = vorwarnungMonate && vorwarnungMonate < 12 ? vorwarnungMonate : null

  return (
    <div className="terminchart">
      <div className="terminchart__legende">
        {STAND.map(([s, text]) => (
          <span key={s}><span className={`terminchart__farbe terminchart__farbe--${s}`} />{text}</span>
        ))}
      </div>
      <div className="terminchart__flaeche" onMouseLeave={() => setHover(null)} role="img" aria-label="Offene Termine der nächsten 12 Monate nach Stand">
        {ticks.map((v) => (
          <div key={v} className={`terminchart__gitter ${v === 0 ? 'terminchart__gitter--null' : ''}`} style={{ bottom: `${(v / oben) * 100}%` }}>
            <span>{v}</span>
          </div>
        ))}
        {markeIndex !== null && (
          <div className="terminchart__marke" style={{ left: `${(markeIndex / 12) * 100}%` }}>
            <span>← bis hier Ihre Vorwarnzeit ({vorwarnungMonate} Monate)</span>
          </div>
        )}
        <div className="terminchart__saeulen">
          {daten.map((d, i) => (
            <div
              key={d.monat}
              className={`terminchart__spalte ${hover === i ? 'terminchart__spalte--hover' : ''}`}
              onMouseEnter={() => setHover(i)}
              onClick={() => setHover(i)}
            >
              {/* von oben nach unten: später, jetzt, beauftragt → beauftragt liegt an der Grundlinie */}
              {['spaeter', 'jetzt', 'beauftragt'].map((s, j, alle) =>
                d[s] > 0 ? (
                  <div
                    key={s}
                    className={`terminchart__segment terminchart__farbe--${s} ${alle.slice(0, j).every((x) => d[x] === 0) ? 'terminchart__segment--oben' : ''}`}
                    style={{ height: `calc(${(d[s] / oben) * 100}% - 2px)` }}
                  />
                ) : null,
              )}
            </div>
          ))}
        </div>
        {hover !== null && (
          <div
            className="terminchart__tooltip"
            style={{ left: `${((hover + 0.5) / 12) * 100}%`, transform: `translate(${hover < 2 ? '-20%' : hover > 9 ? '-80%' : '-50%'}, -100%)` }}
          >
            <strong>{monatsname(daten[hover].monat, true)}</strong>
            {daten[hover].summe === 0 ? (
              <div>keine offenen Termine</div>
            ) : (
              STAND.filter(([s]) => daten[hover][s] > 0).map(([s, text]) => (
                <div key={s}><span className={`terminchart__farbe terminchart__farbe--${s}`} /> {daten[hover][s]} {text}</div>
              ))
            )}
          </div>
        )}
      </div>
      <div className="terminchart__achse">
        {daten.map((d) => <span key={d.monat}>{monatsname(d.monat)}</span>)}
      </div>
    </div>
  )
}
