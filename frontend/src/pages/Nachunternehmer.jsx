import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { mitSicht } from '../lib/adresse'
import { ART } from '../begriffe'
import InfoBox from '../components/InfoBox'
import { Segmente } from './Uebersicht'
import './Nachunternehmer.css'

const LEER = { firma: '', ansprechpartner: '', email: '', telefon: '', konditionen: '' }

export default function Nachunternehmer({ kontext }) {
  if (kontext.unterseite === 'puenktlichkeit') return <Puenktlichkeit kontext={kontext} />
  if (kontext.unterseite === 'wer-macht-was') return <WerMachtWas kontext={kontext} />
  return <Kontakte />
}

const URTEIL = (prozent) =>
  prozent < 80 ? ['chip--rot', '✕ Gespräch führen', 'rot'] : prozent < 90 ? ['chip--gelb', '! beobachten', 'gelb'] : ['chip--gruen', '✓ zuverlässig', 'gruen']

// Wer liefert Nachweise rechtzeitig, und wo hakt es?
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
  useEffect(() => {
    api(mitSicht(`/api/nachunternehmer/kennzahlen?gewerk=${encodeURIComponent(gewerk)}&leistung=${leistung}`, kontext)).then((d) => d.success && setDaten(d))
  }, [kontext.sicht, gewerk, leistung])
  if (!daten) return <div className="laden">Lade Pünktlichkeit …</div>

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Nachunternehmer nach Pünktlichkeit</h1>
          <p className="untertitel">Wer liefert Nachweise rechtzeitig, und wo hakt es? Die schwächsten stehen zuerst.</p>
        </div>
      </div>
      <section className="karte">
        <div className="filter">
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
          <div className="leer">In den letzten 12 Monaten war für diese Auswahl nichts fällig.</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead>
                <tr><th>Firma</th><th>Gewerk</th><th className="zahlspalte">Termine</th><th>Pünktlich nachgewiesen</th><th className="zahlspalte">Jetzt überfällig</th><th className="zahlspalte">Berichte mit Lücken</th><th>Einschätzung</th></tr>
              </thead>
              <tbody>
                {daten.firmen.map((f) => {
                  const [chip, text, farbe] = URTEIL(f.prozent)
                  return (
                    <tr key={f.firma}>
                      <td><strong>{f.firma}</strong></td>
                      <td className="leise">{f.gewerke.join(', ')}</td>
                      <td className="zahlspalte">{f.termine}</td>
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
          Fristen der letzten 12 Monate. Pünktlich heißt: Der Nachweis lag bis zur Frist in PROOFM vor. Berichte mit Lücken: Beim Eingang über die Upload-Seite fehlte eine Pflichtangabe.
          Bei wenigen Terminen ist die Einschätzung nur ein Anhaltspunkt.
        </p>
      </section>
    </div>
  )
}

// Jede vergebene Leistung mit Firma und Ansprechpartner (US08)
function WerMachtWas({ kontext }) {
  const [leistungen, setLeistungen] = useState(null)
  const [suche, setSuche] = useSearchParams()
  const firma = suche.get('firma') || 'alle'
  useEffect(() => {
    api(mitSicht('/api/nachunternehmer/leistungen', kontext)).then((d) => setLeistungen(d.leistungen || []))
  }, [kontext.sicht])
  if (!leistungen) return <div className="laden">Lade Leistungen …</div>
  const liste = leistungen.filter((l) => firma === 'alle' || l.firma === firma)

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Wer macht was wo</h1>
          <p className="untertitel">Jede vergebene Leistung mit Firma und Ansprechpartner, damit Rückfragen sofort an die richtige Stelle gehen.</p>
        </div>
      </div>
      <section className="karte">
        <div className="filter">
          <label className="filter__wahl">
            Firma
            <select
              value={firma}
              onChange={(e) => {
                const neu = new URLSearchParams(suche)
                if (e.target.value === 'alle') neu.delete('firma')
                else neu.set('firma', e.target.value)
                setSuche(neu, { replace: true })
              }}
            >
              <option value="alle">Alle Firmen</option>
              {[...new Set(leistungen.map((l) => l.firma))].sort().map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
        </div>
        {liste.length === 0 ? (
          <div className="leer">Noch keine Leistung an einen Nachunternehmer vergeben.</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead><tr><th>Objekt</th><th>Anlage und Leistung</th><th>Firma</th><th>Ansprechpartner</th><th>Upload-Seite</th></tr></thead>
              <tbody>
                {liste.map((l) => (
                  <tr key={l.id}>
                    <td>{l.objekt}<div className="leise">{l.bereich}</div></td>
                    <td><Link to={l.pfad}>{l.anlage}</Link><div className="leise">{ART[l.art]}{l.leistung ? ` · ${l.leistung}` : ''}</div></td>
                    <td><strong>{l.firma}</strong></td>
                    <td>{l.ansprechpartner || '–'}<div className="leise">{l.telefon}{l.telefon && l.email ? ' · ' : ''}{l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}</div></td>
                    <td><a href={`/upload/${l.portalToken}`} target="_blank" rel="noreferrer">Seite ansehen ↗</a></td>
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

// Stammdaten der Firmen
function Kontakte() {
  const [liste, setListe] = useState(null)
  const [form, setForm] = useState(LEER)
  const [bearbeiteId, setBearbeiteId] = useState(null)
  const [fehler, setFehler] = useState('')

  const laden = () => api('/api/nachunternehmer').then((d) => setListe(d.nachunternehmer || []))
  useEffect(() => { laden() }, [])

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
    if (!confirm(`${n.firma} löschen? Zugeordnete Positionen verlieren den Nachunternehmer.`)) return
    await api(`/api/nachunternehmer/${n.id}`, { method: 'DELETE' })
    laden()
  }

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Kontakte</h1>
          <p className="untertitel">Externe Fachfirmen, an die Sie Leistungen vergeben. Die Upload-Seite ist für sie kostenlos.</p>
        </div>
      </div>

      <InfoBox id="nachunternehmer" hilfe="module">
        <p>
          Hier pflegen Sie die <strong>externen Fachfirmen</strong> (Nachunternehmer), die Wartungen in Ihrem Auftrag durchführen.
        </p>
        <ul>
          <li>Neue Firma im Formular eintragen und auf „Hinzufügen“ klicken.</li>
          <li>
            Danach wählen Sie sie unter <strong>Anlagen › Leistungen und Vergabe</strong> für jede Leistung mit Vergabe „extern“ aus.
          </li>
          <li>
            Berichte reicht die Firma über die <strong>Upload-Seite für Betriebe</strong> ein (Nachweise › Upload-Seite für Betriebe).
            Ein Konto braucht sie dafür nicht.
          </li>
        </ul>
      </InfoBox>

      <form className="karte" onSubmit={speichern} style={{ marginBottom: '1rem' }}>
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
      </form>

      <section className="karte">
        {!liste ? (
          <div className="laden">Lade …</div>
        ) : liste.length === 0 ? (
          <div className="leer">Noch keine Nachunternehmer.</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead>
                <tr><th>Firma</th><th>Ansprechpartner</th><th>Kontakt</th><th>Konditionen</th><th></th></tr>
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
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button className="btn btn--klein" onClick={() => { setBearbeiteId(n.id); setForm(n); window.scrollTo(0, 0) }}>Bearbeiten</button>{' '}
                      <button className="btn btn--klein btn--gefahr" onClick={() => loeschen(n)}>✕</button>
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
