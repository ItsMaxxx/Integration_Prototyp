import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, BEGRIFFE, vergabeText } from '../begriffe'
import Kennzahl from '../components/Kennzahl'
import Terminchart from '../components/Terminchart'
import Wochenchart from '../components/Wochenchart'
import InfoTipp from '../components/InfoTipp'
import './Uebersicht.css'

// Übersicht › Kennzahlen: „Was muss ich heute tun?“ – für alle eigenen Objekte oder ein Objekt
export default function Uebersicht({ kontext }) {
  const [termine, setTermine] = useState(null)
  const [einstellungen, setEinstellungen] = useState(null)
  const [northstar, setNorthstar] = useState(null)
  const [erinnerungen, setErinnerungen] = useState([])
  const [suche, setSuche] = useSearchParams()
  const objektId = kontext.objekt?.id

  useEffect(() => {
    api(mitSicht('/api/termine', kontext)).then((d) => setTermine(d.termine || []))
    api('/api/einstellungen').then((d) => setEinstellungen(d.einstellungen))
    if (!objektId) api('/api/dashboard').then((d) => setNorthstar(d.northstar))
    api(mitSicht('/api/erinnerungen', kontext)).then((d) => setErinnerungen(d.erinnerungen || []))
  }, [kontext.sicht])

  const objekte = kontext.objekte
  const pfadVon = useMemo(() => Object.fromEntries(objekte.map((o) => [o.id, o.pfad])), [objekte])
  if (!termine || !einstellungen) return <div className="laden">Lade Übersicht …</div>

  // Filter stehen in der Adresse: ?objekt=<slug>&art=sv|wartung
  const filterObjekt = objektId ? null : objekte.find((o) => o.slug === suche.get('objekt'))
  const filterArt = suche.get('art')
  const setze = (schluessel, wert) => {
    const neu = new URLSearchParams(suche)
    if (!wert || wert === 'alle') neu.delete(schluessel)
    else neu.set(schluessel, wert)
    setSuche(neu, { replace: true })
  }

  const heute = new Date()
  const heuteIso = heute.toISOString().slice(0, 10)
  const rot = termine.filter((t) => t.ampel === 'rot').sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))
  const gelb = termine.filter((t) => t.ampel === 'gelb')
  const nachgewiesen = termine.filter((t) => t.status === 'nachgewiesen').length
  const quote = nachgewiesen + rot.length === 0 ? 100 : Math.round((nachgewiesen / (nachgewiesen + rot.length)) * 100)
  const prueffaelle = kontext.zaehler?.prueffaelle ?? 0

  const kuenftig = termine.filter(
    (t) =>
      t.status === 'offen' &&
      t.faellig_am >= heuteIso &&
      (!filterObjekt || t.objekt_id === filterObjekt.id) &&
      (!filterArt || (filterArt === 'sv' ? t.art === 'sv_pruefung' : t.art === 'wartung')),
  )
  const anlagePfad = (t) => `${pfadVon[t.objekt_id]}/anlagen/${t.anlage_slug}`
  const vorwarnung = einstellungen.vorwarnungMonate
  const begruessung = heute.getHours() < 11 ? 'Guten Morgen.' : heute.getHours() < 18 ? 'Guten Tag.' : 'Guten Abend.'

  return (
    <div className="seite uebersicht">
      {kontext.objekt ? (
        <ObjektKopf kontext={kontext} prueffaelle={prueffaelle} />
      ) : (
        <div className="seite__kopf">
          <div>
            <h1>
              {begruessung} {rot.length} {rot.length === 1 ? 'Termin ist' : 'Termine sind'} überfällig, {gelb.length} jetzt beauftragen.
            </h1>
            <p className="untertitel">
              Ihre Vorwarnzeit: {vorwarnung} Monate. Gelb wird, was innerhalb dieser Zeit fällig und noch nicht beauftragt ist.{' '}
              <Link to="/einstellungen/vorwarnzeit">Ändern</Link>
            </p>
          </div>
          <NeuesObjektKnopf />
        </div>
      )}

      {erinnerungen.length > 0 && <Erinnerungen liste={erinnerungen} pfadVon={pfadVon} />}

      <div className="raster raster--4">
        <Kennzahl titel={BEGRIFFE.ueberfaellig.name} wert={rot.length} farbe={rot.length ? 'rot' : 'gruen'} hinweis="Frist abgelaufen, kein Nachweis" info={BEGRIFFE.ueberfaellig.erklaerung} to={baueAdresse(kontext.basis, 'termine', 'ueberfaellig')} />
        <Kennzahl titel={BEGRIFFE.jetztBeauftragen.name} wert={gelb.length} farbe={gelb.length ? 'gelb' : undefined} hinweis={`in den nächsten ${vorwarnung} Monaten fällig, noch keine Firma`} info={BEGRIFFE.jetztBeauftragen.erklaerung} to={baueAdresse(kontext.basis, 'termine', 'beauftragung-offen')} />
        <Kennzahl titel={BEGRIFFE.bittePruefen.name} wert={prueffaelle} farbe={prueffaelle ? 'blau' : undefined} hinweis="Berichte, die PROOFM nicht sicher zuordnet" info={BEGRIFFE.bittePruefen.erklaerung} to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle')} />
        <Kennzahl titel={BEGRIFFE.nachweisquote.name} wert={quote} einheit="%" farbe={quote >= 95 ? 'gruen' : quote >= 80 ? 'gelb' : 'rot'} hinweis="Anteil fälliger Termine mit Nachweis" info={BEGRIFFE.nachweisquote.erklaerung} />
      </div>

      <section className="karte">
        <h2>Termine der nächsten 12 Monate</h2>
        <p className="leise">{kuenftig.length} offene Termine. Fahren Sie über einen Monat für die Aufteilung.</p>
        <div className="filter">
          {!objektId && (
            <Segmente
              titel="Objekt"
              wert={filterObjekt?.slug || 'alle'}
              optionen={[['alle', 'Alle'], ...objekte.map((o) => [o.slug, o.name])]}
              onWahl={(w) => setze('objekt', w)}
            />
          )}
          <Segmente titel="Leistung" wert={filterArt || 'alle'} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={(w) => setze('art', w)} />
          <Link className="filter__rechts" to={baueAdresse(filterObjekt?.pfad || kontext.basis, 'termine', 'vorschau', null, { monate: 12, art: filterArt })}>
            Als Liste öffnen
          </Link>
        </div>
        <Terminchart termine={kuenftig} heute={heute} vorwarnungMonate={vorwarnung} />
      </section>

      <div className="raster raster--2">
        <section className="karte">
          <h2>Überfällig {objektId ? 'in diesem Objekt' : 'in meinen Objekten'}</h2>
          {rot.length === 0 ? (
            <div className="leer">✓ Nichts überfällig.</div>
          ) : (
            <div className="tabelle-wrapper">
              <table>
                <thead><tr><th>Seit</th><th>Anlage und Leistung</th>{!objektId && <th>Objekt</th>}</tr></thead>
                <tbody>
                  {rot.slice(0, 8).map((t) => (
                    <tr key={t.id}>
                      <td className="text-rot">vor {-t.rest_tage} Tagen</td>
                      <td>
                        <Link to={anlagePfad(t)}>{t.anlage}</Link>
                        <div className="leise">{ART[t.art]} · Frist {datum(t.faellig_am)} · {vergabeText(t)}</div>
                      </td>
                      {!objektId && <td className="leise">{t.objekt_name}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Link to={baueAdresse(kontext.basis, 'termine', 'ueberfaellig')}>Alle überfälligen Termine</Link>
        </section>

        {objektId ? (
          <section className="karte">
            <h2>Upload-Seite für Betriebe <InfoTipp text={BEGRIFFE.uploadSeite.erklaerung} /></h2>
            <UploadLink objekt={objekte.find((o) => o.id === objektId)} />
          </section>
        ) : (
          <section className="karte">
            <h2>Meine Objekte</h2>
            <div className="tabelle-wrapper">
              <table>
                <thead>
                  <tr><th>Objekt</th><th className="zahlspalte">Quote</th><th className="zahlspalte">Überfällig</th><th className="zahlspalte">Beauftragen</th><th className="zahlspalte">Prüffälle</th></tr>
                </thead>
                <tbody>
                  {objekte.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link to={baueAdresse(o.pfad, 'uebersicht')}><strong>{o.name}</strong></Link>
                        <div className="leise">{o.zaehler?.anlagen ?? 0} Anlagen · {o.bereich_name}</div>
                      </td>
                      <td className="zahlspalte">{o.kennzahlen.nachweisquote} %</td>
                      <td className={`zahlspalte ${o.kennzahlen.rot ? 'text-rot' : ''}`}>{o.kennzahlen.rot}</td>
                      <td className="zahlspalte">{o.kennzahlen.gelb}</td>
                      <td className="zahlspalte">{o.zaehler?.prueffaelle ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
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
          <button className="btn btn--gefahr" onClick={loeschen}>Objekt löschen</button>
        </div>
      </div>
    </>
  )
}

// Erinnerungen der Bereichs- oder Niederlassungsleitung, deren Anlass noch besteht; je Fall nur die neueste
function Erinnerungen({ liste, pfadVon }) {
  const faelle = [...new Map([...liste].reverse().map((e) => [`${e.termin_id}|${e.protokoll_id}`, e])).values()]
  return (
    <div className="banner banner--gelb" role="status">
      <span className="zahl zahl--gelb">{faelle.length}</span>
      <span>
        <strong>Ihre Leitung bittet um Klärung:</strong>
        {faelle.map((e) => (
          <div key={e.id}>
            {e.termin_id ? (
              <><Link to={`${pfadVon[e.objekt_id]}/anlagen/${e.anlage_slug}`}>{e.anlage}</Link>, {ART[e.leistung_art]} mit Frist {datum(e.faellig_am)}</>
            ) : (
              <>Prüffall <Link to={baueAdresse(pfadVon[e.objekt_id], 'nachweise', 'prueffaelle', e.nummer)}>{e.dateiname}</Link></>
            )}{' '}
            <span className="leise">({e.objekt_name}, {e.von_name} am {datum(e.gesendet_am)})</span>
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

function NeuesObjektKnopf() {
  const [offen, setOffen] = useState(false)
  const [form, setForm] = useState({ name: '', adresse: '', auftraggeber: '', planStart: '' })
  const [fehler, setFehler] = useState('')
  const setze = (feld) => (e) => setForm({ ...form, [feld]: e.target.value })

  async function speichern(e) {
    e.preventDefault()
    const antwort = await api('/api/objekte', { method: 'POST', body: form })
    if (!antwort.success) return setFehler(antwort.message)
    // Neues Objekt: weiter zum LV-Import; der Rahmen lädt die Objektliste beim Adresswechsel neu
    location.assign(`${antwort.pfad}/anlagen/lv-import`)
  }

  if (!offen) return <button className="btn btn--primaer" onClick={() => setOffen(true)}>+ Objekt anlegen</button>
  return (
    <form className="karte neues-objekt" onSubmit={speichern}>
      <h2>Neues Objekt</h2>
      {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
      <div className="neues-objekt__felder">
        <label>Name*<input value={form.name} onChange={setze('name')} required autoFocus /></label>
        <label>Adresse<input value={form.adresse} onChange={setze('adresse')} /></label>
        <label>Auftraggeber<input value={form.auftraggeber} onChange={setze('auftraggeber')} /></label>
        <label>Planungsbeginn<input type="date" value={form.planStart} onChange={setze('planStart')} /></label>
      </div>
      <div className="zeile">
        <button className="btn btn--primaer">Anlegen und LV einlesen →</button>
        <button type="button" className="btn" onClick={() => setOffen(false)}>Abbrechen</button>
      </div>
    </form>
  )
}
