import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum, euro, zyklusText } from '../api'
import { baueAdresse } from '../lib/adresse'
import { mehrzahl } from '../components/Leitung'
import { ART, BEGRIFFE } from '../begriffe'
import Ampel from '../components/Ampel'
import InfoTipp from '../components/InfoTipp'
import Anlage from './Anlage'
import LvImport from './LvImport'
import { PrueffallBanner } from './Uebersicht'
import './Anlagen.css'

// Anlagen: Anlagenliste, Leistungen und Vergabe, LV einlesen. Auf Anlagenebene die Anlagenseite.
export default function Anlagen({ kontext }) {
  if (kontext.ebene === 'anlage') return <Anlage kontext={kontext} />
  if (!kontext.objekt && kontext.unterseite !== 'liste') return <ObjektWaehlen kontext={kontext} />
  if (kontext.unterseite === 'lv-import') return <LvImport kontext={kontext} />
  if (kontext.unterseite === 'vergabe') return <Vergabe kontext={kontext} />
  return <Anlagenliste kontext={kontext} />
}

// Vergabe und LV-Import gehören zu genau einem Objekt
function ObjektWaehlen({ kontext }) {
  const titel = kontext.unterseite === 'lv-import' ? 'LV einlesen' : 'Leistungen und Vergabe'
  return (
    <div className="seite">
      <div className="seite__kopf"><div><h1>{titel}</h1><p className="untertitel">Für welches Objekt?</p></div></div>
      <section className="karte">
        <ul className="objektwahl">
          {kontext.objekte.map((o) => (
            <li key={o.id}><Link to={baueAdresse(o.pfad, 'anlagen', kontext.unterseite)}>{o.name}</Link> <span className="leise">{o.zaehler?.anlagen ?? 0} Anlagen</span></li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function useObjektDetails(kontext) {
  const [details, setDetails] = useState(null)
  const ids = kontext.objekt ? [kontext.objekt.id] : kontext.objekte.map((o) => o.id)
  useEffect(() => {
    Promise.all(ids.map((id) => api(`/api/objekte/${id}`))).then((liste) => setDetails(liste.map((d) => d.objekt).filter(Boolean)))
  }, [ids.join(',')])
  return [details, () => Promise.all(ids.map((id) => api(`/api/objekte/${id}`))).then((liste) => setDetails(liste.map((d) => d.objekt).filter(Boolean)))]
}

function Anlagenliste({ kontext }) {
  const [details] = useObjektDetails(kontext)
  if (!details) return <div className="laden">Lade Anlagen …</div>
  const anzahlAnlagen = details.reduce((s, o) => s + o.anlagen.length, 0)
  const anzahlPflichten = details.reduce((s, o) => s + o.positionen.length, 0)
  return (
    <div className="seite">
      {kontext.objekt && kontext.zaehler?.prueffaelle > 0 && <PrueffallBanner kontext={kontext} anzahl={kontext.zaehler.prueffaelle} />}
      <div className="seite__kopf">
        <div>
          <h1>Anlagen</h1>
          <p className="leise">{mehrzahl(anzahlAnlagen, 'Anlage', 'Anlagen')} mit {mehrzahl(anzahlPflichten, 'Pflicht', 'Pflichten')}</p>
          <p className="untertitel">Eine Anlage bündelt ihre Pflichten: Wartung im Turnus und SV-Prüfung im Prüfintervall.</p>
        </div>
        {kontext.objekt && <Link className="btn" to={baueAdresse(kontext.basis, 'anlagen', 'lv-import')}>LV einlesen</Link>}
      </div>
      {details.map((objekt) => (
        <section key={objekt.id} className="karte">
          {!kontext.objekt && <h2><Link to={baueAdresse(objekt.pfad, 'anlagen')}>{objekt.name}</Link></h2>}
          {objekt.anlagen.length === 0 ? (
            <div className="leer">Noch keine Anlagen. <Link to={baueAdresse(objekt.pfad, 'anlagen', 'lv-import')}>LV einlesen →</Link></div>
          ) : (
            <div className="anlagenkarten">
              {objekt.anlagen.map((a) => <Anlagenkarte key={a.id} anlage={a} objekt={objekt} />)}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}

function Anlagenkarte({ anlage, objekt }) {
  const leistungen = objekt.positionen.filter((p) => p.anlage_id === anlage.id)
  const naechster = (p) => objekt.termine.find((t) => t.position_id === p.id && t.status === 'offen')
  const meta = [anlage.equipment_nr || 'Equipment-Nr. fehlt', anlage.hersteller, anlage.baujahr && `Baujahr ${anlage.baujahr}`, anlage.pruforganisation].filter(Boolean).join(' · ')
  return (
    <div className="anlagenkarte">
      <div>
        <Link to={`${objekt.pfad}/anlagen/${anlage.slug}`} className="anlagenkarte__name">{anlage.bezeichnung}</Link>
        <div className="leise">{meta}</div>
      </div>
      <table className="anlagenkarte__leistungen">
        <tbody>
          {leistungen.map((p) => {
            const t = naechster(p)
            return (
              <tr key={p.id}>
                <td>{ART[p.art]}</td>
                <td className="leise">{zyklusText(p.zyklus_monate)}</td>
                <td className="leise">{t ? `Frist ${datum(t.faellig_am)}` : 'kein offener Termin'}</td>
                <td>{t && <Ampel farbe={t.ampel} text={t.ampel === 'grau' && t.vergeben ? 'beauftragt' : undefined} />}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Leistungen und Vergabe: wer welche Leistung ausführt
function Vergabe({ kontext }) {
  const [details, neuLaden] = useObjektDetails(kontext)
  const [nachunternehmer, setNachunternehmer] = useState([])
  useEffect(() => { api('/api/nachunternehmer').then((d) => setNachunternehmer(d.nachunternehmer || [])) }, [])
  if (!details) return <div className="laden">Lade Leistungen …</div>
  const objekt = details[0]

  async function speichern(position, aenderung) {
    const neu = { verantwortung: position.verantwortung, kostenstelle: position.kostenstelle, nachunternehmerId: position.nachunternehmer_id, ...aenderung }
    await api(`/api/positionen/${position.id}`, { method: 'PATCH', body: neu })
    await neuLaden()
    kontext.aktualisieren()
  }
  async function loeschen(position) {
    if (!confirm(`Leistung ${position.pos_nr || ''} ${position.anlage} inkl. Terminen löschen?`)) return
    await api(`/api/positionen/${position.id}`, { method: 'DELETE' })
    await neuLaden()
    kontext.aktualisieren()
  }

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Leistungen und Vergabe</h1>
          <p className="untertitel">Legen Sie je Leistung fest, wer sie ausführt. Vergebene Leistungen werden nie gelb.</p>
        </div>
      </div>
      <section className="karte">
        {objekt.positionen.length === 0 ? (
          <div className="leer">Noch keine Leistungen. <Link to={baueAdresse(kontext.basis, 'anlagen', 'lv-import')}>LV einlesen →</Link></div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Pos.</th>
                  <th>Anlage und Leistung</th>
                  <th>Turnus</th>
                  <th>Preis</th>
                  <th>Vergabe <InfoTipp text={BEGRIFFE.vergabe.erklaerung} /></th>
                  <th>Kostenstelle oder Firma</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {objekt.positionen.map((p) => (
                  <tr key={p.id}>
                    <td>{p.pos_nr || '–'}</td>
                    <td>
                      <Link to={`${objekt.pfad}/anlagen/${p.anlage_slug}`}>{p.anlage}</Link>
                      <div className="leise">{ART[p.art]}{p.leistung ? ` · ${p.leistung}` : ''}</div>
                    </td>
                    <td>{zyklusText(p.zyklus_monate)}</td>
                    <td>{euro(p.preis)}</td>
                    <td>
                      <select value={p.verantwortung} onChange={(e) => speichern(p, { verantwortung: e.target.value })} aria-label="Vergabe">
                        <option value="intern">intern</option>
                        <option value="extern">extern</option>
                      </select>
                    </td>
                    <td>
                      {p.verantwortung === 'intern' ? (
                        <input
                          defaultValue={p.kostenstelle || ''}
                          placeholder="Kostenstelle"
                          aria-label="Kostenstelle"
                          onBlur={(e) => e.target.value !== (p.kostenstelle || '') && speichern(p, { kostenstelle: e.target.value })}
                        />
                      ) : (
                        <select value={p.nachunternehmer_id || ''} onChange={(e) => speichern(p, { nachunternehmerId: e.target.value })} aria-label="Nachunternehmer">
                          <option value="">– Firma wählen –</option>
                          {nachunternehmer.map((n) => <option key={n.id} value={n.id}>{n.firma}</option>)}
                        </select>
                      )}
                    </td>
                    <td><button className="btn btn--klein btn--gefahr" onClick={() => loeschen(p)} title="Leistung löschen">✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {objekt.lvDokumente.length > 0 && (
          <div className="lv-dokumente">
            <h3>Eingelesene Leistungsverzeichnisse</h3>
            {objekt.lvDokumente.map((d) => (
              <div key={d.id} className="leise">
                {d.dateiname} · {d.anzahl_positionen} Leistungen · {d.methode === 'claude' ? 'mit KI gelesen' : 'regelbasiert gelesen'} · {datum(d.importiert_am)}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
