import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse } from '../lib/adresse'

// Mängel aus Berichten als Folgeaufgaben. Ein Mangel hat eine eigene Adresse (…/maengel/offen/M-2026-0141).
// Die Statuskette vom Angebot bis zur Nachprüfung folgt mit AP10; bis dahin offen oder erledigt.
export default function Maengel({ kontext }) {
  const [maengel, setMaengel] = useState(null)
  const objektId = kontext.objekt?.id
  const status = kontext.unterseite === 'alle' ? '' : kontext.unterseite

  const laden = () => api(`/api/maengel${objektId ? `?objektId=${objektId}` : ''}`).then((d) => setMaengel(d.maengel || []))
  useEffect(() => { laden() }, [objektId])
  // Zugeschickter Link auf einen Mangel: Zeile markieren und hinscrollen
  useEffect(() => {
    if (maengel && kontext.kennung) document.getElementById(kontext.kennung)?.scrollIntoView({ block: 'center' })
  }, [maengel, kontext.kennung])

  async function umschalten(m) {
    await api(`/api/maengel/${m.id}`, { method: 'PATCH', body: { status: m.status === 'offen' ? 'erledigt' : 'offen' } })
    await laden()
    kontext.aktualisieren()
  }

  if (!maengel) return <div className="laden">Lade Mängel …</div>
  const liste = maengel.filter((m) => !status || m.status === status)
  const titel = { offen: 'Offene Mängel', erledigt: 'Erledigte Mängel', '': 'Alle Mängel' }[status]

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>{titel}</h1>
          <p className="untertitel">Meldet ein Bericht einen Defekt, legt PROOFM daraus eine Folgeaufgabe an. Über „Bericht“ öffnet sich das Original.</p>
        </div>
      </div>
      <section className="karte">
        {liste.length === 0 ? (
          <div className="leer">{status === 'offen' ? '✓ Keine offenen Mängel.' : 'Keine Mängel.'}</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead>
                <tr><th>Nummer</th><th>Mangel</th>{!objektId && <th>Objekt</th>}<th>Anlage</th><th>Bericht</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {liste.map((m) => (
                  <tr key={m.id} id={m.nummer} className={kontext.kennung === m.nummer ? 'zeile--markiert' : ''}>
                    <td><Link to={baueAdresse(kontext.basis, 'maengel', kontext.unterseite, m.nummer)}>{m.nummer}</Link></td>
                    <td>{m.beschreibung}<div className="leise">erkannt am {datum(m.erstellt_am)}</div></td>
                    {!objektId && <td className="leise">{m.objekt_name}</td>}
                    <td>{m.anlage ? m.anlage : <span className="leise">noch keiner Anlage zugeordnet</span>}</td>
                    <td><a href={`/api/protokolle/${m.protokoll_id}/datei`} target="_blank" rel="noreferrer">{m.protokoll_datei}</a></td>
                    <td><span className={`chip ${m.status === 'offen' ? 'chip--rot' : 'chip--gruen'}`}>{m.status}</span></td>
                    <td><button className="btn btn--klein" onClick={() => umschalten(m)}>{m.status === 'offen' ? 'erledigt' : 'wieder öffnen'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {kontext.kennung && !liste.some((m) => m.nummer === kontext.kennung) && (
          <div className="meldung meldung--info">
            Mangel {kontext.kennung} steht nicht in dieser Liste.{' '}
            <Link to={baueAdresse(kontext.basis, 'maengel', 'alle', kontext.kennung)}>In allen Mängeln suchen</Link>
          </div>
        )}
      </section>
    </div>
  )
}
