import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, fehlendeAngaben } from '../begriffe'
import ZuordnungChip from './ZuordnungChip'
import './ProtokollTabelle.css'

// Eingegangene Berichte. Prüffälle verlinken auf ihre Prüffall-Seite, wo die Entscheidung fällt.
export default function ProtokollTabelle({ sicht, objektId, basis, grenze, neuLadenSignal, onAenderung }) {
  const [protokolle, setProtokolle] = useState(null)
  const [meldung, setMeldung] = useState(null)

  const laden = () => api(mitSicht('/api/protokolle', { sicht })).then((d) => setProtokolle(d.protokolle || []))
  useEffect(() => { laden() }, [sicht, neuLadenSignal])

  async function aktion(pfad, methode = 'POST') {
    const antwort = await api(pfad, { method: methode })
    setMeldung(antwort.success ? null : antwort.message)
    await laden()
    onAenderung?.()
  }

  if (!protokolle) return <div className="laden">Lade Berichte …</div>
  if (protokolle.length === 0) return <div className="leer">Noch keine Berichte eingegangen.</div>
  const zeilen = grenze ? protokolle.slice(0, grenze) : protokolle

  return (
    <>
      {meldung && <div className="meldung meldung--fehler">{meldung}</div>}
      <div className="tabelle-wrapper">
        <table className="protokolltabelle">
          <thead>
            <tr>
              <th>Eingang</th>
              <th>Bericht</th>
              {!objektId && <th>Objekt</th>}
              <th>Zugeordnet zu</th>
              <th>Ergebnis</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map((p) => (
              <tr key={p.id}>
                <td>
                  {datum(p.eingegangen_am)}
                  <div className="leise">{p.quelle === 'portal' ? `Upload-Seite${p.absender ? ` · ${p.absender}` : ''}` : 'intern'}</div>
                </td>
                <td>
                  <a href={`/api/protokolle/${p.id}/datei`} target="_blank" rel="noreferrer">{p.dateiname}</a>
                  <div className="leise">{p.nummer} · durchgeführt {datum(p.durchfuehrung_am)}</div>
                  {p.anhaenge?.map((a) => <div key={a.id} className="leise">+ nachgereicht: <a href={`/api/anhaenge/${a.id}/datei`} target="_blank" rel="noreferrer">{a.dateiname}</a></div>)}
                </td>
                {!objektId && <td className="leise">{p.objekt_name}</td>}
                <td>
                  {p.zuordnung === 'pruefen' ? (
                    <span className="leise">{p.vorschlaege.length ? p.vorschlaege.slice(0, 2).map((v) => v.anlage).join(' oder ') + '?' : 'keine passende Anlage'}</span>
                  ) : p.anlage ? (
                    <>
                      {p.anlage}
                      <div className="leise">{ART[p.art] || ''} · Frist {datum(p.faellig_am)}</div>
                    </>
                  ) : (
                    '–'
                  )}
                </td>
                <td>
                  <ZuordnungChip zuordnung={p.zuordnung} />
                  {/* Nur bei Uploads der Betriebe: Dort lässt sich die Angabe nachfordern */}
                  {p.quelle === 'portal' && fehlendeAngaben(p.pflichtangaben)?.length > 0 && <div className="leise">nicht gefunden: {fehlendeAngaben(p.pflichtangaben).join(', ')}</div>}
                </td>
                <td className="protokolltabelle__aktionen">
                  {p.zuordnung === 'pruefen' && (
                    <Link className="btn btn--klein btn--primaer" to={baueAdresse(basis, 'nachweise', 'prueffaelle', p.nummer)}>Jetzt prüfen</Link>
                  )}
                  {(p.zuordnung === 'auto' || p.zuordnung === 'manuell') && (
                    <button className="btn btn--klein" onClick={() => aktion(`/api/protokolle/${p.id}/aufheben`)} title="Zuordnung zurücknehmen, der Bericht wird ein Prüffall">
                      Zuordnung falsch
                    </button>
                  )}
                  <button
                    className="btn btn--klein btn--gefahr"
                    title="Bericht löschen"
                    onClick={() => confirm(`${p.dateiname} löschen?`) && aktion(`/api/protokolle/${p.id}`, 'DELETE')}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
