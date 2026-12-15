import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART } from '../begriffe'
import InfoBox from '../components/InfoBox'
import { Objektfilter, gewaehltesObjekt } from '../components/Leitung'
import { Segmente } from './Uebersicht'
import './Nachunternehmer.css'

const LEER = { firma: '', ansprechpartner: '', email: '', telefon: '', konditionen: '' }

export default function Nachunternehmer({ kontext }) {
  if (kontext.unterseite === 'puenktlichkeit') return <Puenktlichkeit kontext={kontext} />
  if (kontext.unterseite === 'kontakte') return <Kontakte kontext={kontext} />
  return <WerMachtWas kontext={kontext} />
}

const URTEIL = (prozent) =>
  prozent < 80 ? ['chip--rot', '✕ Klärungsbedarf', 'rot'] : prozent < 90 ? ['chip--gelb', '! beobachten', 'gelb'] : ['chip--gruen', '✓ zuverlässig', 'gruen']

// Pünktlichkeit der Nachweise je Firma
function Puenktlichkeit({ kontext }) {
  const [daten, setDaten] = useState(null)
  const [suche, setSuche] = useSearchParams()
  const gewerk = suche.get('gewerk') || 'alle'
  const leistung = suche.get('leistung') || 'alle'
  const setze = (schluessel, wert) => {
    const neu = new URLSearchParams(suche)
    if (wert === 'alle') neu.delete(schluessel)
    else neu.set(schluessel, wert)
    setSuche(neu, { replace: true })
  }
  // Die Leitung filtert nach Objekt; im Objekt ist die Sicht schon richtig
  const objekt = kontext.objekt ? null : gewaehltesObjekt(kontext, suche)
  const sicht = objekt ? `objektId=${objekt.id}` : kontext.sicht
  useEffect(() => {
    api(mitSicht(`/api/nachunternehmer/kennzahlen?gewerk=${encodeURIComponent(gewerk)}&leistung=${leistung}`, { sicht })).then((d) => d.success && setDaten(d))
  }, [sicht, gewerk, leistung])
  const mitBereichen = kontext.leitung === 'niederlassung' && !kontext.bereichWahl
  if (!daten) return <div className="laden">Lade Pünktlichkeit …</div>

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Nachunternehmer nach Pünktlichkeit</h1>
          <p className="untertitel">Rechtzeitigkeit der Nachweise je Firma, aufsteigend nach Pünktlichkeit sortiert.</p>
        </div>
      </div>
      <section className="karte">
        <div className="filter">
          {!kontext.objekt && <Objektfilter kontext={kontext} objekt={objekt} />}
          <label className="filter__wahl">
            Gewerk
            <select value={gewerk} onChange={(e) => setze('gewerk', e.target.value)}>
              <option value="alle">Alle Gewerke</option>
              {daten.gewerke.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
            </select>
          </label>
          <Segmente titel="Leistung" wert={leistung} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={(w) => setze('leistung', w)} />
        </div>
        {daten.firmen.length === 0 ? (
          <div className="leer">Für diese Auswahl waren in den letzten 12 Monaten keine Termine fällig.</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead>
                <tr><th>Firma</th><th>Gewerk</th><th className="zahlspalte">Termine</th>{mitBereichen && <th className="zahlspalte">Bereiche</th>}<th>Pünktlich nachgewiesen</th><th className="zahlspalte">Jetzt überfällig</th><th className="zahlspalte">Berichte mit Lücken</th><th>Einschätzung</th></tr>
              </thead>
              <tbody>
                {daten.firmen.map((f) => {
                  const [chip, text, farbe] = URTEIL(f.prozent)
                  return (
                    <tr key={f.firma}>
                      <td><Link to={baueAdresse(kontext.basis, 'nachunternehmer', 'wer-macht-was', null, { firma: f.firma, objekt: objekt?.slug })}><strong>{f.firma}</strong></Link></td>
                      <td className="leise">{f.gewerke.join(', ')}</td>
                      <td className="zahlspalte">{f.termine}</td>
                      {mitBereichen && <td className="zahlspalte">{f.bereiche ? `in ${f.bereiche} ${f.bereiche === 1 ? 'Bereich' : 'Bereichen'}` : '–'}</td>}
                      <td>
                        <div className="puenktlich">
                          <span className="puenktlich__spur" title="gestrichelt: Ziel 95 %"><span className={`puenktlich__balken puenktlich__balken--${farbe}`} style={{ width: `${f.prozent}%` }} /></span>
                          {f.prozent} %
                        </div>
                      </td>
                      <td className={`zahlspalte ${f.ueberfaellig ? 'text-rot' : ''}`}>{f.ueberfaellig}</td>
                      <td className="zahlspalte">{f.luecken === null ? '–' : `${f.luecken} %`}</td>
                      <td><span className={`chip ${chip}`}>{text}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="leise">
          Betrachtet werden Fristen der letzten 12 Monate. Pünktlich nachgewiesen: Der Nachweis lag bis zur Frist in PROOFM vor. Berichte mit Lücken: Beim Eingang über die Upload-Seite fehlte mindestens eine Pflichtangabe.
          Bei geringer Terminanzahl ist die Einschätzung nur bedingt aussagekräftig.
          {mitBereichen && ' Firmen, die in vielen Bereichen arbeiten, können Gegenstand von Rahmenverträgen sein.'}
        </p>
      </section>
    </div>
  )
}

const INTERN = 'Eigene Teams'
const OFFEN = 'Noch nicht vergeben'
const ausfuehrende = (l) => l.firma || (l.kostenstelle ? INTERN : OFFEN)

// Zuständigkeiten nachschlagen: Welche Firma betreut welche Anlage, und wer ist der Ansprechpartner? (US08)
function WerMachtWas({ kontext }) {
  const [leistungen, setLeistungen] = useState(null)
  const [suche, setSuche] = useSearchParams()
  const firma = suche.get('firma') || 'alle'
  const gewerk = suche.get('gewerk') || 'alle'
  const text = suche.get('suche') || ''
  useEffect(() => {
    api(mitSicht('/api/nachunternehmer/leistungen', kontext)).then((d) => setLeistungen(d.leistungen || []))
  }, [kontext.sicht])
  if (!leistungen) return <div className="laden">Lade Leistungen …</div>

  const setze = (schluessel, wert) => {
    const neu = new URLSearchParams(suche)
    if (!wert || wert === 'alle') neu.delete(schluessel)
    else neu.set(schluessel, wert)
    setSuche(neu, { replace: true })
  }
  const eines = Boolean(kontext.objekt)
  const objekt = eines ? null : gewaehltesObjekt(kontext, suche)
  const worte = text.toLowerCase().split(/\s+/).filter(Boolean)
  const liste = leistungen.filter((l) => {
    const inhalt = [l.anlage, l.leistung, l.gewerk, l.standort, l.firma, l.ansprechpartner, !eines && l.objekt].filter(Boolean).join(' ').toLowerCase()
    return (!objekt || l.objektId === objekt.id) && (firma === 'alle' || ausfuehrende(l) === firma) && (gewerk === 'alle' || l.gewerk === gewerk) && worte.every((w) => inhalt.includes(w))
  })
  const werte = (feld) => [...new Set(leistungen.map(feld))].sort((a, b) => a.localeCompare(b, 'de'))

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Wer macht was wo</h1>
          <p className="untertitel">Zuständige Firma und Ansprechpartner je Anlage. Leistungen der eigenen Teams sind enthalten.</p>
        </div>
      </div>
      <section className="karte">
        <div className="filter">
          {!eines && <Objektfilter kontext={kontext} objekt={objekt} />}
          <label className="filter__wahl">
            Suche
            <input type="search" value={text} placeholder="z. B. Lüftung oder Aufzug" onChange={(e) => setze('suche', e.target.value)} />
          </label>
          <label className="filter__wahl">
            Gewerk
            <select value={gewerk} onChange={(e) => setze('gewerk', e.target.value)}>
              <option value="alle">Alle Gewerke</option>
              {werte((l) => l.gewerk).map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          <label className="filter__wahl">
            Firma
            <select value={firma} onChange={(e) => setze('firma', e.target.value)}>
              <option value="alle">Alle</option>
              {werte(ausfuehrende).map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
        </div>
        {liste.length === 0 ? (
          <div className="leer">{leistungen.length ? 'Keine Treffer. Bitte Suche oder Filter anpassen.' : 'Noch keine Leistungen vorhanden. Sie entstehen beim Einlesen des Leistungsverzeichnisses.'}</div>
        ) : !eines ? (
          <Zustaendigkeiten leistungen={liste} />
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead><tr><th>Anlage und Leistung</th><th>Standort</th><th>Zuständig</th><th>Ansprechpartner</th></tr></thead>
              <tbody>
                {liste.map((l) => (
                  <tr key={l.id}>
                    <td><Link to={l.pfad}>{l.anlage}</Link><div className="leise">{ART[l.art]}{l.leistung ? ` · ${l.leistung}` : ''}</div></td>
                    <td className="leise">{l.standort || '–'}</td>
                    <td>{ausfuehrende(l) === OFFEN ? <Link to={baueAdresse(l.objektPfad, 'anlagen', 'vergabe')}>noch nicht vergeben</Link> : <Zustaendig leistung={l} />}</td>
                    <td><Kontakt leistung={l} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Zustaendig({ leistung: l }) {
  if (l.firma) return <strong>{l.firma}</strong>
  if (l.kostenstelle) return <>{INTERN}<div className="leise">{l.kostenstelle}</div></>
  return <span className="text-gelb">noch nicht vergeben</span>
}

function Kontakt({ leistung: l }) {
  return (
    <>
      {l.ansprechpartner || '–'}
      <div className="leise">
        {l.telefon && <a href={`tel:${l.telefon.replace(/[^+\d]/g, '')}`}>{l.telefon}</a>}
        {l.telefon && l.email ? ' · ' : ''}
        {l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}
      </div>
    </>
  )
}

// Für die Leitung zusammengefasst: eine Zeile je Objekt, Gewerk und Firma statt einer je Leistung
function Zustaendigkeiten({ leistungen }) {
  const gruppen = new Map()
  for (const l of leistungen) {
    const schluessel = [l.objektId, l.gewerk, l.firma || l.kostenstelle || ''].join('|')
    if (!gruppen.has(schluessel)) gruppen.set(schluessel, { schluessel, l, anzahl: 0, anlagen: new Set() })
    const g = gruppen.get(schluessel)
    g.anzahl++
    g.anlagen.add(l.anlage)
  }
  return (
    <div className="tabelle-wrapper">
      <table>
        <thead><tr><th>Objekt</th><th>Gewerk</th><th>Zuständig</th><th>Ansprechpartner</th><th className="zahlspalte">Leistungen</th></tr></thead>
        <tbody>
          {[...gruppen.values()].map(({ schluessel, l, anzahl, anlagen }) => (
            <tr key={schluessel}>
              <td><Link to={baueAdresse(l.objektPfad, 'uebersicht')}>{l.objekt}</Link></td>
              <td>{l.gewerk}<div className="leise">{[...anlagen].join(', ')}</div></td>
              <td><Zustaendig leistung={l} /></td>
              <td><Kontakt leistung={l} /></td>
              <td className="zahlspalte">{anzahl}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Stammdaten der Firmen, die in den eigenen Objekten arbeiten oder noch nirgends beauftragt sind
function Kontakte({ kontext }) {
  const [liste, setListe] = useState(null)
  const [form, setForm] = useState(LEER)
  const [bearbeiteId, setBearbeiteId] = useState(null)
  const [fehler, setFehler] = useState('')
  // Die Niederlassung sieht die Kontakte, pflegt sie aber nicht (Backend: requireNichtNiederlassung)
  const nurLesen = kontext.leitung === 'niederlassung'

  const laden = () => api(mitSicht('/api/nachunternehmer', kontext)).then((d) => setListe((d.nachunternehmer || []).filter((n) => n.kontakt)))
  useEffect(() => { laden() }, [kontext.sicht])

  const setze = (feld) => (e) => setForm({ ...form, [feld]: e.target.value })

  async function speichern(e) {
    e.preventDefault()
    const antwort = bearbeiteId
      ? await api(`/api/nachunternehmer/${bearbeiteId}`, { method: 'PUT', body: form })
      : await api('/api/nachunternehmer', { method: 'POST', body: form })
    if (!antwort.success) return setFehler(antwort.message || 'Speichern fehlgeschlagen.')
    setFehler('')
    setForm(LEER)
    setBearbeiteId(null)
    laden()
  }

  async function loeschen(n) {
    if (!confirm(`${n.firma} löschen? Die zugeordneten Leistungen sind danach nicht mehr vergeben.`)) return
    const antwort = await api(`/api/nachunternehmer/${n.id}`, { method: 'DELETE' })
    setFehler(antwort.success ? '' : antwort.message)
    laden()
  }

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Kontakte</h1>
          <p className="untertitel">{kontext.objekt ? 'Fachfirmen in diesem Objekt.' : 'Fachfirmen in Ihren Objekten.'} Die Nutzung der Upload-Seite ist für die Firmen kostenfrei.</p>
        </div>
      </div>

      <InfoBox id="nachunternehmer" hilfe="module">
        <p>
          Hier pflegen Sie die <strong>externen Fachfirmen</strong> (Nachunternehmer), die in Ihrem Auftrag Wartungen durchführen.
        </p>
        <ul>
          <li>Neue Firma im Formular erfassen und mit „Hinzufügen“ speichern.</li>
          <li>
            Anschließend ordnen Sie die Firma unter <strong>Anlagen › Leistungen und Vergabe</strong> jeder Leistung mit Vergabe „extern“ zu.
          </li>
          <li>
            Die Firma reicht Berichte über die <strong>Upload-Seite für Betriebe</strong> ein (Nachweise › Upload-Seite für Betriebe).
            Ein Benutzerkonto braucht sie dafür nicht, aber einen eigenen Zugangscode, den die Objektleitung dort erzeugt.
          </li>
        </ul>
      </InfoBox>

      {nurLesen ? null : <form className="karte" onSubmit={speichern} style={{ marginBottom: '1rem' }}>
        <h2>{bearbeiteId ? 'Nachunternehmer bearbeiten' : 'Neuer Nachunternehmer'}</h2>
        {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
        <div className="raster raster--4" style={{ marginBottom: '0.9rem' }}>
          <label>Firma*<input value={form.firma} onChange={setze('firma')} required /></label>
          <label>Ansprechpartner<input value={form.ansprechpartner || ''} onChange={setze('ansprechpartner')} /></label>
          <label>E-Mail<input type="email" value={form.email || ''} onChange={setze('email')} /></label>
          <label>Telefon<input value={form.telefon || ''} onChange={setze('telefon')} /></label>
        </div>
        <label style={{ marginBottom: '0.9rem' }}>Konditionen<input value={form.konditionen || ''} onChange={setze('konditionen')} /></label>
        <div className="zeile">
          <button className="btn btn--primaer">{bearbeiteId ? 'Speichern' : 'Hinzufügen'}</button>
          {bearbeiteId && <button type="button" className="btn" onClick={() => { setBearbeiteId(null); setForm(LEER) }}>Abbrechen</button>}
        </div>
      </form>}

      <section className="karte">
        {!liste ? (
          <div className="laden">Lade …</div>
        ) : liste.length === 0 ? (
          <div className="leer">Noch keine Nachunternehmer erfasst.</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead>
                <tr><th>Firma</th><th>Ansprechpartner</th><th>Kontakt</th><th>Konditionen</th><th className="zahlspalte">Leistungen</th><th></th></tr>
              </thead>
              <tbody>
                {liste.map((n) => (
                  <tr key={n.id}>
                    <td><strong>{n.firma}</strong></td>
                    <td>{n.ansprechpartner || '–'}</td>
                    <td>
                      {n.email && <div><a href={`mailto:${n.email}`}>{n.email}</a></div>}
                      {n.telefon && <div className="leise">{n.telefon}</div>}
                    </td>
                    <td>{n.konditionen || '–'}</td>
                    <td className="zahlspalte">
                      {n.leistungen > 0 ? <Link to={baueAdresse(kontext.basis, 'nachunternehmer', 'wer-macht-was', null, { firma: n.firma })}>{n.leistungen}</Link> : <span className="leise">keine</span>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      {!nurLesen && <><button className="btn btn--klein" onClick={() => { setBearbeiteId(n.id); setForm(n); window.scrollTo(0, 0) }}>Bearbeiten</button>{' '}
                      <button className="btn btn--klein btn--gefahr" disabled={n.auchAnderswo} title={n.auchAnderswo ? 'Die Firma ist auch in anderen Objekten tätig und kann deshalb nicht gelöscht werden' : 'Firma löschen'} onClick={() => loeschen(n)}>✕</button></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
