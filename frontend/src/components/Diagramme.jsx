import { useState } from 'react'
import { Link } from 'react-router-dom'
import { monatsname } from '../api'
import './Diagramme.css'

// Gemeinsame Diagramm-Bausteine der Leitungsseiten. Regeln (docs/Recherche_Grafiken.md):
//   - Name führt zum Objektblatt, Balken oder Säule zur gefilterten Liste derselben Ebene.
//   - Jedes Diagramm hat eine Tabellenansicht; Farbe steht nie allein (Legende, Tooltip, Zahl).
//   - Farben: Status (fristgerecht/verspätet/fehlt) aus den Ampelfarben, Altersklassen als eine Farbreihe Rot,
//     je älter, desto heller (geprüft auf dunklem Grund mit dem Palettenprüfer, siehe Diagramme.css).

// Segmente der Monatsbilanz, von unten nach oben
export const BILANZ = [
  { schluessel: 'fristgerecht', name: 'Fristgerecht nachgewiesen', klasse: 'fristgerecht' },
  { schluessel: 'verspaetet', name: 'Verspätet nachgewiesen', klasse: 'verspaetet' },
  { schluessel: 'fehlt', name: 'Nachweis fehlt (überfällig)', klasse: 'fehlt' },
]

// Altersklassen überfälliger Termine, die ältesten zuerst (am Anfang des Balkens)
export const ALTER = [
  { schluessel: 'ueber90', name: 'über 90 Tage', klasse: 'alter-ueber90' },
  { schluessel: 'bis90', name: '31 bis 90 Tage', klasse: 'alter-bis90' },
  { schluessel: 'bis30', name: 'bis 30 Tage', klasse: 'alter-bis30' },
]

const summe = (werte, segmente) => segmente.reduce((s, g) => s + (werte[g.schluessel] || 0), 0)

export function Legende({ segmente, zusatz }) {
  return (
    <div className="diagramm__legende">
      {segmente.map((g) => (
        <span key={g.schluessel}><span className={`diagramm__farbe diagramm__farbe--${g.klasse}`} />{g.name}</span>
      ))}
      {zusatz}
    </div>
  )
}

// Kopfzeile eines Diagramms: Legende links, Umschalter Diagramm/Tabelle rechts
function Kopf({ segmente, zusatz, alsTabelle, umschalten }) {
  return (
    <div className="diagramm__kopf">
      <Legende segmente={segmente} zusatz={zusatz} />
      <button type="button" className="btn btn--klein" onClick={umschalten} aria-pressed={alsTabelle}>
        {alsTabelle ? 'Als Diagramm' : 'Als Tabelle'}
      </button>
    </div>
  )
}

function Hinweis({ titel, werte, segmente, zusatz }) {
  return (
    <div className="diagramm__tooltip" role="tooltip">
      <strong>{titel}</strong>
      {segmente.map((g) => (
        <div key={g.schluessel} className="diagramm__tooltip-zeile">
          <span><span className={`diagramm__farbe diagramm__farbe--${g.klasse}`} />{g.name}</span>
          <b>{werte[g.schluessel] || 0}</b>
        </div>
      ))}
      {zusatz && <div className="diagramm__tooltip-zusatz">{zusatz}</div>}
    </div>
  )
}

// Ein Balken aus Segmenten; Breite relativ zu max. Mit `to` ist der Balken ein Link.
function Stapel({ werte, segmente, max, to, label }) {
  const gesamt = summe(werte, segmente)
  const inhalt = (
    <span className="balken__fuellung" style={{ width: `${(gesamt / max) * 100}%` }}>
      {segmente.map((g) =>
        werte[g.schluessel] ? (
          <span key={g.schluessel} className={`balken__segment diagramm__farbe--${g.klasse}`} style={{ flexGrow: werte[g.schluessel] }} />
        ) : null,
      )}
    </span>
  )
  if (to && gesamt > 0) return <Link className="balken__spur balken__spur--link" to={to} aria-label={label}>{inhalt}</Link>
  return <span className="balken__spur" aria-label={label} role="img">{inhalt}</span>
}

/**
 * Horizontale, gestapelte Balken je Zeile (z. B. überfällige Termine je Objekt nach Alter).
 * zeilen: [{ id, name, nameTo, unter, werte: {schluessel: n}, balkenTo, zusatz }]
 */
export function Balkenliste({ zeilen, segmente, einheit = 'Termine', leer = 'Keine Einträge.', spalteName = 'Objekt' }) {
  const [alsTabelle, setAlsTabelle] = useState(false)
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...zeilen.map((z) => summe(z.werte, segmente)))
  if (zeilen.length === 0) return <div className="leer">{leer}</div>
  const text = (z) => `${z.name}: ${summe(z.werte, segmente)} ${einheit}, ${segmente.map((g) => `${g.name} ${z.werte[g.schluessel] || 0}`).join(', ')}`

  return (
    <div className="diagramm">
      <Kopf segmente={segmente} alsTabelle={alsTabelle} umschalten={() => setAlsTabelle(!alsTabelle)} />
      {alsTabelle ? (
        <div className="tabelle-wrapper">
          <table>
            <thead>
              <tr><th>{spalteName}</th>{segmente.map((g) => <th key={g.schluessel} className="zahlspalte">{g.name}</th>)}<th className="zahlspalte">Summe</th></tr>
            </thead>
            <tbody>
              {zeilen.map((z) => (
                <tr key={z.id}>
                  <td>{z.nameTo ? <Link to={z.nameTo}>{z.name}</Link> : z.name}</td>
                  {segmente.map((g) => <td key={g.schluessel} className="zahlspalte">{z.werte[g.schluessel] || 0}</td>)}
                  <td className="zahlspalte"><strong>{summe(z.werte, segmente)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="balkenliste" onMouseLeave={() => setHover(null)}>
          {zeilen.map((z) => (
            <div
              key={z.id}
              className="balkenliste__zeile"
              onMouseEnter={() => setHover(z.id)}
              onFocus={() => setHover(z.id)}
              onBlur={() => setHover(null)}
            >
              <div className="balkenliste__name">
                {z.nameTo ? <Link to={z.nameTo}>{z.name}</Link> : z.name}
                {z.unter && <div className="leise">{z.unter}</div>}
              </div>
              <Stapel werte={z.werte} segmente={segmente} max={max} to={z.balkenTo} label={text(z)} />
              <span className="balkenliste__zahl">
                {summe(z.werte, segmente)}
                {z.zusatz && <span className="leise"> {z.zusatz}</span>}
              </span>
              {hover === z.id && summe(z.werte, segmente) > 0 && <Hinweis titel={z.name} werte={z.werte} segmente={segmente} zusatz={z.hinweis} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Gestapelte Säulen je Monat (Bilanz je Fälligkeitsmonat). monate: [{ monat: '2026-11', ...werte }].
 * to(m) liefert für einen Monat das Ziel der Säule oder null.
 */
export function Monatssaeulen({ monate, segmente = BILANZ, to, ziel }) {
  const [alsTabelle, setAlsTabelle] = useState(false)
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...monate.map((m) => summe(m, segmente)))
  const n = monate.length
  const nachgewiesen = (m) => (m.fristgerecht || 0) + (m.verspaetet || 0)
  const anteil = (teil, m) => (summe(m, segmente) ? Math.round((teil / summe(m, segmente)) * 100) : null)
  if (monate.every((m) => summe(m, segmente) === 0)) return <div className="leer">In diesem Zeitraum war für diese Auswahl nichts fällig.</div>

  return (
    <div className="diagramm">
      <Kopf segmente={segmente} alsTabelle={alsTabelle} umschalten={() => setAlsTabelle(!alsTabelle)} />
      {alsTabelle ? (
        <div className="tabelle-wrapper">
          <table>
            <thead>
              <tr>
                <th>Fällig im</th>
                {segmente.map((g) => <th key={g.schluessel} className="zahlspalte">{g.name}</th>)}
                <th className="zahlspalte">Fristgerecht</th>
              </tr>
            </thead>
            <tbody>
              {monate.map((m) => (
                <tr key={m.monat}>
                  <td>{monatsname(m.monat, true)}</td>
                  {segmente.map((g) => <td key={g.schluessel} className="zahlspalte">{m[g.schluessel] || 0}</td>)}
                  <td className="zahlspalte">{anteil(m.fristgerecht || 0, m) === null ? '–' : `${anteil(m.fristgerecht || 0, m)} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="saeulen" style={{ '--spalten': n }} onMouseLeave={() => setHover(null)}>
          <div className="saeulen__flaeche">
            {monate.map((m, i) => {
              const gesamt = summe(m, segmente)
              const ziel_ = to?.(m)
              const label = `${monatsname(m.monat, true)}: ${gesamt} fällig, ${segmente.map((g) => `${g.name} ${m[g.schluessel] || 0}`).join(', ')}`
              const saeule = (
                <span className="saeulen__saeule" style={{ height: `${(gesamt / max) * 100}%` }}>
                  {[...segmente].reverse().map((g) =>
                    m[g.schluessel] ? <span key={g.schluessel} className={`saeulen__segment diagramm__farbe--${g.klasse}`} style={{ flexGrow: m[g.schluessel] }} /> : null,
                  )}
                </span>
              )
              const gemeinsam = {
                className: `saeulen__spalte ${ziel_ ? 'saeulen__spalte--link' : ''}`,
                onMouseEnter: () => setHover(i),
                onFocus: () => setHover(i),
                onBlur: () => setHover(null),
                'aria-label': label,
              }
              return ziel_ ? (
                <Link key={m.monat} to={ziel_} {...gemeinsam}>{saeule}</Link>
              ) : (
                <span key={m.monat} tabIndex={0} role="img" {...gemeinsam}>{saeule}</span>
              )
            })}
            {hover !== null && (
              <div
                className="saeulen__tooltip-ort"
                style={{ left: `${((hover + 0.5) / n) * 100}%`, transform: `translateX(${hover < 2 ? '-10%' : hover > n - 3 ? '-90%' : '-50%'})` }}
              >
                <Hinweis
                  titel={`Fällig im ${monatsname(monate[hover].monat, true)}`}
                  werte={monate[hover]}
                  segmente={segmente}
                  zusatz={
                    summe(monate[hover], segmente) === 0
                      ? 'Nichts fällig.'
                      : `${anteil(monate[hover].fristgerecht || 0, monate[hover])} % fristgerecht, ${anteil(nachgewiesen(monate[hover]), monate[hover])} % nachgewiesen${ziel ? ` (Ziel ${ziel} %)` : ''}`
                  }
                />
              </div>
            )}
          </div>
          <div className="saeulen__achse">
            {monate.map((m, i) => (
              <span key={m.monat}>{n <= 12 || (n - 1 - i) % 3 === 0 ? `${monatsname(m.monat)}${m.monat.endsWith('-01') || n > 12 ? ` ${m.monat.slice(2, 4)}` : ''}` : ''}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Bullet: Istwert als Balken auf 0–100 %, Ziel als Strich, Grenzbereiche als Graustufen
 * (unter der Eingreif-Grenze, bis zum Ziel, ab dem Ziel).
 */
export function Bullet({ wert, ziel, grenze }) {
  if (wert === null || wert === undefined) return null
  return (
    <div
      className="bullet"
      role="img"
      aria-label={`${wert} % bei Ziel ${ziel} %, Eingreifen unter ${grenze} %`}
      title={`Ist ${wert} % · Ziel ${ziel} % · Eingreifen unter ${grenze} %`}
    >
      <span className="bullet__bereich bullet__bereich--kritisch" style={{ width: `${grenze}%` }} />
      <span className="bullet__bereich bullet__bereich--mittel" style={{ left: `${grenze}%`, width: `${Math.max(0, ziel - grenze)}%` }} />
      <span className="bullet__bereich bullet__bereich--gut" style={{ left: `${ziel}%`, width: `${100 - ziel}%` }} />
      <span className="bullet__wert" style={{ width: `${wert}%` }} />
      <span className="bullet__ziel" style={{ left: `${ziel}%` }} />
    </div>
  )
}

// Sparkline: Verlauf einer Quote (Werte 0–100, null = nichts fällig), letzter Punkt markiert
export function Sparkline({ werte, label }) {
  const punkte = werte.map((v, i) => [i, v]).filter(([, v]) => v !== null)
  if (punkte.length < 2) return <span className="leise">–</span>
  const min = Math.min(...punkte.map(([, v]) => v))
  const max = Math.max(...punkte.map(([, v]) => v))
  const unten = Math.max(0, Math.min(min, max - 10))
  const B = 72
  const H = 20
  const x = (i) => (i / (werte.length - 1)) * B
  const y = (v) => H - 2 - ((v - unten) / Math.max(1, max - unten)) * (H - 4)
  const pfad = punkte.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const [li, lv] = punkte[punkte.length - 1]
  return (
    <svg className="sparkline" width={B + 4} height={H} viewBox={`-2 0 ${B + 4} ${H}`} role="img" aria-label={label}>
      <title>{label}</title>
      <path d={pfad} />
      <circle cx={x(li)} cy={y(lv)} r="2.5" />
    </svg>
  )
}
