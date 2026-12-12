import { useState } from 'react'
import { monatsname } from '../api'
import './Quotenverlauf.css'

// Nachweisquote je Monatsende als Linien, eine je Bereich, dazu das Ziel als gestrichelte Linie.
// Farben gegen den dunklen Hintergrund geprüft (Helligkeit, Rot-Grün-Schwäche, Kontrast); jeder Bereich
// behält seine Farbe. Ab dem vierten Bereich grau, die Zuordnung trägt dann der Tooltip und die Tabelle.
const FARBEN = ['#338ced', '#e76624', '#00a888']
export const reihenFarbe = (i) => FARBEN[i] || '#8fa3b8'

const MAX = 100

export default function Quotenverlauf({ reihen, ziel }) {
  const [hover, setHover] = useState(null)
  const [alsTabelle, setAlsTabelle] = useState(false)
  const monate = reihen[0]?.punkte.map((p) => p.monat) || []
  const n = monate.length
  const werte = reihen.flatMap((r) => r.punkte.map((p) => p.quote)).filter((v) => v !== null)
  if (werte.length === 0) return <div className="leer">In diesem Zeitraum war für diese Auswahl noch nichts fällig.</div>

  const min = Math.min(80, Math.max(0, Math.floor((Math.min(...werte) - 3) / 10) * 10))
  const x = (i) => (i / (n - 1)) * 100
  const y = (v) => ((MAX - v) / (MAX - min)) * 100
  const schritt = MAX - min > 50 ? 20 : MAX - min > 25 ? 10 : 5
  const ticks = []
  for (let v = MAX; v >= min; v -= schritt) ticks.push(v)

  // Monate ohne fällige Termine haben keine Quote: dort ist die Linie unterbrochen
  const pfad = (punkte) => {
    let offen = false
    return punkte
      .map((p, i) => {
        if (p.quote === null) {
          offen = false
          return ''
        }
        const befehl = `${offen ? 'L' : 'M'}${x(i).toFixed(2)} ${y(p.quote).toFixed(2)}`
        offen = true
        return befehl
      })
      .join(' ')
  }

  // Beschriftung am Linienende; liegen Enden zu dicht, rücken sie auseinander
  const enden = reihen
    .map((r, i) => ({ i, name: r.name, quote: r.punkte[n - 1].quote }))
    .filter((e) => e.quote !== null)
    .map((e) => ({ ...e, top: y(e.quote) }))
    .sort((a, b) => a.top - b.top)
  for (let k = 1; k < enden.length; k++) enden[k].top = Math.max(enden[k].top, enden[k - 1].top + 9)

  const stelle = hover ?? n - 1
  const bewegen = (e) => {
    const richtung = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!richtung) return
    e.preventDefault()
    setHover(Math.min(n - 1, Math.max(0, stelle + richtung)))
  }

  return (
    <div className="verlauf">
      <div className="verlauf__kopf">
        <div className="verlauf__legende">
          {reihen.length > 1 && reihen.map((r, i) => (
            <span key={r.id}><span className="verlauf__strich" style={{ background: reihenFarbe(i) }} />{r.name}</span>
          ))}
          <span><span className="verlauf__strich verlauf__strich--ziel" />Ziel {ziel} %</span>
        </div>
        <button type="button" className="btn btn--klein" onClick={() => setAlsTabelle(!alsTabelle)}>{alsTabelle ? 'Als Diagramm' : 'Als Tabelle'}</button>
      </div>
      {alsTabelle ? (
        <div className="tabelle-wrapper">
          <table>
            <thead><tr><th>Monat</th>{reihen.map((r) => <th key={r.id} className="zahlspalte">{r.name}</th>)}</tr></thead>
            <tbody>
              {monate.map((m, i) => (
                <tr key={m}>
                  <td>{monatsname(m, true)}</td>
                  {reihen.map((r) => <td key={r.id} className="zahlspalte">{r.punkte[i].quote === null ? '–' : `${r.punkte[i].quote} %`}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div
            className="verlauf__flaeche"
            tabIndex={0}
            role="img"
            aria-label={`Nachweisquote je Monatsende: ${enden.map((e) => `${e.name} zuletzt ${e.quote} %`).join(', ')}. Pfeiltasten zeigen einzelne Monate.`}
            onMouseLeave={() => setHover(null)}
            onBlur={() => setHover(null)}
            onKeyDown={bewegen}
          >
            {ticks.map((v) => <div key={v} className="verlauf__gitter" style={{ top: `${y(v)}%` }}><span>{v} %</span></div>)}
            {ziel >= min && <div className="verlauf__ziel" style={{ top: `${y(ziel)}%` }} />}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {reihen.map((r, i) => <path key={r.id} d={pfad(r.punkte)} stroke={reihenFarbe(i)} vectorEffect="non-scaling-stroke" />)}
            </svg>
            {hover !== null && <div className="verlauf__kreuz" style={{ left: `${x(hover)}%` }} />}
            {reihen.map((r, i) =>
              r.punkte[stelle].quote === null ? null : (
                <span key={r.id} className="verlauf__punkt" style={{ left: `${x(stelle)}%`, top: `${y(r.punkte[stelle].quote)}%`, background: reihenFarbe(i) }} />
              ),
            )}
            {hover === null && enden.map((e) => <span key={e.i} className="verlauf__ende" style={{ top: `${e.top}%` }}>{e.quote} %</span>)}
            {monate.map((m, i) => (
              <div
                key={m}
                className="verlauf__treffer"
                style={{ left: `${x(i) - 50 / (n - 1)}%`, width: `${100 / (n - 1)}%` }}
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              />
            ))}
            {hover !== null && (
              <div className="verlauf__tooltip" style={{ left: `${x(hover)}%`, transform: `translate(${hover < 2 ? '0' : hover > n - 3 ? '-100%' : '-50%'}, -100%)` }}>
                <strong>{monatsname(monate[hover], true)}</strong>
                {reihen.map((r, i) => (
                  <div key={r.id}>
                    <span className="verlauf__strich" style={{ background: reihenFarbe(i) }} />
                    {r.name} <b>{r.punkte[hover].quote === null ? 'nichts fällig' : `${r.punkte[hover].quote} %`}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="verlauf__achse">
            {monate.map((m, i) =>
              n <= 12 || (n - 1 - i) % 3 === 0 ? (
                <span key={m} style={{ left: `${x(i)}%` }}>{monatsname(m)}{n > 12 || m.endsWith('-01') ? ` ${m.slice(2, 4)}` : ''}</span>
              ) : null,
            )}
          </div>
        </>
      )}
    </div>
  )
}
