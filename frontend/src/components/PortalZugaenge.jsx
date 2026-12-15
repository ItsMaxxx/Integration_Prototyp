import { useEffect, useState } from 'react'
import { api, datum } from '../api'

// Zugangscodes der Upload-Seite je Firma für ein Objekt. Die Objektleitung erzeugt, erneuert und sperrt sie; die Leitung
// sieht nur, welche Firmen Zugang haben. Ein Code steht genau einmal da, direkt nach dem Erzeugen.
export default function PortalZugaenge({ objekt, bearbeiten }) {
  const [zugaenge, setZugaenge] = useState(null)
  const [firmen, setFirmen] = useState([])
  const [neu, setNeu] = useState('')
  const [code, setCode] = useState(null) // { firma, code }
  const [fehler, setFehler] = useState('')

  const laden = () => api(`/api/objekte/${objekt.id}/portal-zugaenge`).then((d) => setZugaenge(d.zugaenge || []))
  useEffect(() => {
    laden()
    if (bearbeiten) api(`/api/nachunternehmer?objektId=${objekt.id}`).then((d) => setFirmen(d.nachunternehmer || []))
  }, [objekt.id])

  async function vergeben(nachunternehmerId, firma, erneuern) {
    if (erneuern && !confirmFrei(firma)) return
    const antwort = await api(`/api/objekte/${objekt.id}/portal-zugaenge`, { method: 'POST', body: { nachunternehmerId } })
    setFehler(antwort.success ? '' : antwort.message)
    if (antwort.success) setCode({ firma: antwort.firma, code: antwort.code })
    setNeu('')
    laden()
  }
  async function sperren(nachunternehmerId) {
    const antwort = await api(`/api/objekte/${objekt.id}/portal-zugaenge/${nachunternehmerId}`, { method: 'DELETE' })
    setFehler(antwort.success ? '' : antwort.message)
    setCode(null)
    laden()
  }

  if (!zugaenge) return <div className="laden">Lade Zugänge …</div>
  const ohneZugang = firmen.filter((f) => !zugaenge.some((z) => z.nachunternehmer_id === f.id))
  const aktiv = zugaenge.filter((z) => !z.gesperrt_am).length

  return (
    <>
      <h3 style={{ marginTop: '1.25rem' }}>Zugänge der Firmen</h3>
      <p className="leise">
        {aktiv === 0 ? 'Noch keine Firma hat einen gültigen Zugangscode.' : `${aktiv} ${aktiv === 1 ? 'Firma hat' : 'Firmen haben'} einen gültigen Zugangscode.`} Ohne Code nimmt die Upload-Seite
        nichts an; jeder Bericht trägt den Namen der Firma, deren Code verwendet wurde.
      </p>
      {code && (
        <div className="banner banner--gelb" role="status">
          <span>
            <strong>Zugangscode für {code.firma}: <code className="zugangscode">{code.code}</code></strong>
            <br />Der Code wird nur jetzt angezeigt. Geben Sie ihn der Firma zusammen mit dem Link, am besten auf einem anderen Weg als den Link. Groß- und Kleinschreibung und Sonderzeichen zählen; am sichersten wird er kopiert statt abgetippt.
          </span>
          <button type="button" className="btn btn--klein" onClick={() => setCode(null)}>Ausblenden</button>
        </div>
      )}
      {fehler && <div className="meldung meldung--fehler" role="alert">{fehler}</div>}
      {zugaenge.length > 0 && (
        <div className="tabelle-wrapper">
          <table>
            <thead><tr><th>Firma</th><th>Stand</th><th>Zuletzt genutzt</th>{bearbeiten && <th></th>}</tr></thead>
            <tbody>
              {zugaenge.map((z) => (
                <tr key={z.nachunternehmer_id}>
                  <td>{z.firma}</td>
                  <td>
                    {z.gesperrt_am ? <span className="chip chip--rot">gesperrt seit {datum(z.gesperrt_am)}</span> : <span className="chip chip--gruen">gültig</span>}
                    <div className="leise">Code vom {datum(z.erstellt_am)}{z.erstellt_von ? `, ${z.erstellt_von}` : ''}</div>
                  </td>
                  <td>{z.zuletzt_genutzt ? datum(z.zuletzt_genutzt) : <span className="leise">noch nicht</span>}</td>
                  {bearbeiten && (
                    <td className="zahlspalte">
                      <span className="zeile" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn--klein" onClick={() => vergeben(z.nachunternehmer_id, z.firma, !z.gesperrt_am)}>
                          {z.gesperrt_am ? 'Neuen Code erzeugen' : 'Code erneuern'}
                        </button>
                        {!z.gesperrt_am && <button type="button" className="btn btn--klein btn--gefahr" onClick={() => sperren(z.nachunternehmer_id)}>Sperren</button>}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {bearbeiten && ohneZugang.length > 0 && (
        <div className="zeile" style={{ marginTop: '0.75rem' }}>
          <label className="filter__wahl">
            Firma
            <select value={neu} onChange={(e) => setNeu(e.target.value)}>
              <option value="">– Firma wählen –</option>
              {ohneZugang.map((f) => <option key={f.id} value={f.id}>{f.firma}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn--primaer" disabled={!neu} onClick={() => vergeben(Number(neu))}>Zugangscode erzeugen</button>
        </div>
      )}
    </>
  )
}

// Erneuern macht den bisherigen Code sofort ungültig; das soll nicht aus Versehen passieren
const confirmFrei = (firma) => window.confirm(`Neuen Code für ${firma} erzeugen? Der bisherige Code gilt danach nicht mehr.`)
