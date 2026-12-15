import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, BEGRIFFE, vergabeText } from '../begriffe'
import Kennzahl from '../components/Kennzahl'
import Terminchart from '../components/Terminchart'
import Wochenchart from '../components/Wochenchart'
import InfoTipp from '../components/InfoTipp'
import './Uebersicht.css'

// Übersicht eines Objekts: „Was muss ich heute tun?“ (Niederlassung und Bereich haben pages/Cockpit.jsx)
export default function Uebersicht({ kontext }) {
  const [termine, setTermine] = useState(null)
  const [einstellungen, setEinstellungen] = useState(null)
  const [northstar, setNorthstar] = useState(null)
  const [erinnerungen, setErinnerungen] = useState([])
  const [suche, setSuche] = useSearchParams()

  useEffect(() => {
    api(mitSicht('/api/termine', kontext)).then((d) => setTermine(d.termine || []))
    api('/api/einstellungen').then((d) => setEinstellungen(d.einstellungen))
    api(mitSicht('/api/dashboard', kontext)).then((d) => setNorthstar(d.northstar))
    api(mitSicht('/api/erinnerungen', kontext)).then((d) => setErinnerungen(d.erinnerungen || []))
  }, [kontext.sicht])

  if (!termine || !einstellungen) return <div className="laden">Lade Übersicht …</div>

  // Der Filter steht in der Adresse: ?art=sv|wartung
  const filterArt = suche.get('art')
  const setzeArt = (wert) => setSuche(wert === 'alle' ? {} : { art: wert }, { replace: true })

  const heute = new Date()
  const heuteIso = heute.toISOString().slice(0, 10)
  const rot = termine.filter((t) => t.ampel === 'rot').sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))
  const gelb = termine.filter((t) => t.ampel === 'gelb')
  const nachgewiesen = termine.filter((t) => t.status === 'nachgewiesen').length
  const quote = nachgewiesen + rot.length === 0 ? 100 : Math.round((nachgewiesen / (nachgewiesen + rot.length)) * 100)
  const prueffaelle = kontext.zaehler?.prueffaelle ?? 0

  const kuenftig = termine.filter(
    (t) => t.status === 'offen' && t.faellig_am >= heuteIso && (!filterArt || (filterArt === 'sv' ? t.art === 'sv_pruefung' : t.art === 'wartung')),
  )
  const vorwarnung = einstellungen.vorwarnungMonate

  return (
    <div className="seite uebersicht">
      <ObjektKopf kontext={kontext} prueffaelle={prueffaelle} />

      {erinnerungen.length > 0 && <Erinnerungen liste={erinnerungen} basis={kontext.basis} />}

      <div className="raster raster--4">
        <Kennzahl titel={BEGRIFFE.ueberfaellig.name} wert={rot.length} farbe={rot.length ? 'rot' : 'gruen'} hinweis="Frist abgelaufen, kein Nachweis" info={BEGRIFFE.ueberfaellig.erklaerung} to={baueAdresse(kontext.basis, 'termine', 'ueberfaellig')} />
        <Kennzahl titel={BEGRIFFE.jetztBeauftragen.name} wert={gelb.length} farbe={gelb.length ? 'gelb' : undefined} hinweis={`in den nächsten ${vorwarnung} Monaten fällig, noch keine Firma`} info={BEGRIFFE.jetztBeauftragen.erklaerung} to={baueAdresse(kontext.basis, 'termine', 'beauftragung-offen')} />
        <Kennzahl titel={BEGRIFFE.bittePruefen.name} wert={prueffaelle} farbe={prueffaelle ? 'blau' : undefined} hinweis="Berichte, die PROOFM nicht sicher zuordnet" info={BEGRIFFE.bittePruefen.erklaerung} to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle')} />
        <Kennzahl titel={BEGRIFFE.nachweisquote.name} wert={quote} einheit="%" farbe={quote >= 95 ? 'gruen' : quote >= 80 ? 'gelb' : 'rot'} hinweis="Anteil fälliger Termine mit Nachweis" info={BEGRIFFE.nachweisquote.erklaerung} to={baueAdresse(kontext.basis, 'berichte', 'rueckblick')} />
      </div>

      <section className="karte">
        <h2>Termine der nächsten 12 Monate</h2>
        <p className="leise">{kuenftig.length} offene Termine. Fahren Sie über einen Monat für die Aufteilung.</p>
        <div className="filter">
          <Segmente titel="Leistung" wert={filterArt || 'alle'} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={setzeArt} />
          <Link className="filter__rechts" to={baueAdresse(kontext.basis, 'termine', 'vorschau', null, { monate: 12, art: filterArt })}>
            Als Liste öffnen
          </Link>
        </div>
        <Terminchart termine={kuenftig} heute={heute} vorwarnungMonate={vorwarnung} />
      </section>

      <div className="raster raster--2">
        <section className="karte">
          <h2>Überfällig in diesem Objekt</h2>
          {rot.length === 0 ? (
            <div className="leer">✓ Nichts überfällig.</div>
          ) : (
            <div className="tabelle-wrapper">
              <table>
                <thead><tr><th>Seit</th><th>Anlage und Leistung</th></tr></thead>
                <tbody>
                  {rot.slice(0, 8).map((t) => (
                    <tr key={t.id}>
                      <td className="text-rot">vor {-t.rest_tage} Tagen</td>
                      <td>
                        <Link to={`${kontext.basis}/anlagen/${t.anlage_slug}`}>{t.anlage}</Link>
                        <div className="leise">{ART[t.art]} · Frist {datum(t.faellig_am)} · {vergabeText(t)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Link to={baueAdresse(kontext.basis, 'termine', 'ueberfaellig')}>Alle überfälligen Termine</Link>
        </section>

        <section className="karte">
          <h2>Upload-Seite für Betriebe <InfoTipp text={BEGRIFFE.uploadSeite.erklaerung} /></h2>
          <UploadLink objekt={kontext.objekte.find((o) => o.id === kontext.objekt.id)} />
        </section>
      </div>

      {northstar && (
        <section className="karte">
          <h2>
            Automatisch zugeordnete Nachweise pro Woche
            <InfoTipp text="Wie viele Berichte PROOFM je Kalenderwoche ganz ohne Rückfrage zugeordnet hat. Das ist die zentrale Erfolgskennzahl (North Star)." />
          </h2>
          <Wochenchart wochen={northstar.wochen} />
          <p className="leise">
            {northstar.automatisierungsgrad === null ? '–' : `${northstar.automatisierungsgrad} %`} der zugeordneten Berichte ohne Rückfrage.
          </p>
        </section>
      )}
    </div>
  )
}

export function Segmente({ titel, wert, optionen, onWahl }) {
  return (
    <div className="segmente" role="group" aria-label={typeof titel === 'string' ? titel : undefined}>
      <span className="segmente__titel">{titel}</span>
      {optionen.map(([id, text]) => (
        <button key={id} type="button" className={`segment ${wert === id ? 'segment--aktiv' : ''}`} aria-pressed={wert === id} onClick={() => onWahl(id)}>
          {text}
        </button>
      ))}
    </div>
  )
}

function ObjektKopf({ kontext, prueffaelle }) {
  const navigate = useNavigate()
  const objekt = kontext.objekte.find((o) => o.id === kontext.objekt.id)
  async function loeschen() {
    if (!confirm(`Objekt "${objekt.name}" mit allen Anlagen, Terminen und Berichten löschen?`)) return
    await api(`/api/objekte/${objekt.id}`, { method: 'DELETE' })
    kontext.aktualisieren()
    navigate(`${kontext.session.heim}/uebersicht`)
  }
  if (!objekt) return null
  const istLeitung = kontext.session.user?.rolle !== 'objektleitung'
  return (
    <>
      {prueffaelle > 0 && <PrueffallBanner kontext={kontext} anzahl={prueffaelle} />}
      <div className="seite__kopf">
        <div>
          <h1>{objekt.name}</h1>
          <p className="untertitel">
            {[objekt.adresse, objekt.auftraggeber && `Auftraggeber: ${objekt.auftraggeber}`, `${objekt.zaehler?.anlagen ?? 0} Anlagen`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="zeile">
          <Link className="btn" to={baueAdresse(kontext.basis, 'nachweise', 'eingang')}>Protokoll hochladen</Link>
          <Link className="btn" to={baueAdresse(kontext.basis, 'anlagen', 'lv-import')}>LV einlesen</Link>
          {istLeitung && <button className="btn btn--gefahr" onClick={loeschen}>Objekt löschen</button>}
        </div>
      </div>
    </>
  )
}

// Erinnerungen der Bereichs- oder Niederlassungsleitung, deren Anlass noch besteht; je Fall nur die neueste
function Erinnerungen({ liste, basis }) {
  const faelle = [...new Map([...liste].reverse().map((e) => [`${e.termin_id}|${e.protokoll_id}`, e])).values()]
  return (
    <div className="banner banner--gelb" role="status">
      <span className="zahl zahl--gelb">{faelle.length}</span>
      <span>
        <strong>Ihre Leitung bittet um Klärung:</strong>
        {faelle.map((e) => (
          <div key={e.id}>
            {e.termin_id ? (
              <><Link to={`${basis}/anlagen/${e.anlage_slug}`}>{e.anlage}</Link>, {ART[e.leistung_art]} mit Frist {datum(e.faellig_am)}</>
            ) : (
              <>Prüffall <Link to={baueAdresse(basis, 'nachweise', 'prueffaelle', e.nummer)}>{e.dateiname}</Link></>
            )}{' '}
            <span className="leise">({e.von_name} am {datum(e.gesendet_am)})</span>
          </div>
        ))}
      </span>
    </div>
  )
}

// Prüffälle sind dort sichtbar, wo man arbeitet (R5)
export function PrueffallBanner({ kontext, anzahl }) {
  return (
    <div className="banner banner--blau" role="status">
      <span className="zahl zahl--blau">{anzahl}</span>
      <span>
        <strong>{anzahl === 1 ? '1 Bericht' : `${anzahl} Berichte`} bitte prüfen.</strong> PROOFM ist sich bei der Zuordnung nicht sicher.
      </span>
      <Link className="btn btn--klein btn--primaer" to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle')}>Jetzt prüfen</Link>
    </div>
  )
}

export function UploadLink({ objekt }) {
  const [kopiert, setKopiert] = useState(false)
  if (!objekt) return null
  const link = `${location.origin}/upload/${objekt.portal_token}`
  return (
    <>
      <p className="leise">{BEGRIFFE.uploadSeite.erklaerung}</p>
      <code className="upload-link">{link}</code>
      <div className="zeile">
        <button className="btn btn--klein" onClick={() => { navigator.clipboard?.writeText(link); setKopiert(true) }}>{kopiert ? '✓ Kopiert' : 'Link kopieren'}</button>
        <a className="btn btn--klein" href={link} target="_blank" rel="noreferrer">Öffnen ↗</a>
      </div>
    </>
  )
}
