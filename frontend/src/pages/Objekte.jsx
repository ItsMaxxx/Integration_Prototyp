import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { standRegel } from '../begriffe'
import { Kopf } from '../components/Leitung'
import { Objekttabelle } from './Cockpit'
import './Cockpit.css'
import './Objekte.css'

// Reiter „Objekte“ der Bereichsleitung: vergleichen, Objektleitungen zuweisen, neues Objekt anlegen
export default function Objekte({ kontext }) {
  const Seite = { objektleitungen: Objektleitungen, anlegen: Anlegen }[kontext.unterseite] || Vergleich
  return <Seite kontext={kontext} />
}

function Vergleich({ kontext }) {
  const [daten, setDaten] = useState(null)
  useEffect(() => {
    api(mitSicht('/api/cockpit', kontext)).then(setDaten)
  }, [kontext.sicht])
  if (!daten) return <div className="laden">Lade Objekte …</div>
  if (!daten.success) return <div className="seite"><div className="meldung meldung--fehler">{daten.message}</div></div>
  return (
    <div className="seite cockpit">
      <Kopf titel={`Objekte im ${daten.einheit.name}`}>{standRegel(daten.ziele.eingreifenUnter)} Das Objektblatt ist über den Objektnamen erreichbar.</Kopf>
      <Objekttabelle objekte={daten.objekte} ziele={daten.ziele} />
    </div>
  )
}

const leseLeitungen = (kontext) => api(mitSicht('/api/objektleitungen', kontext)).then((d) => d.objektleitungen || [])

// Wer betreut welches Objekt? Wählbar sind nur freie Personen, weil eine Objektleitung genau ein Objekt hat.
function Objektleitungen({ kontext }) {
  const [leitungen, setLeitungen] = useState(null)
  const [meldung, setMeldung] = useState(null)
  const laden = () => leseLeitungen(kontext).then(setLeitungen)
  useEffect(() => { laden() }, [kontext.sicht])
  if (!leitungen) return <div className="laden">Lade Objektleitungen …</div>
  const frei = leitungen.filter((l) => !l.objektId)

  async function zuweisen(objekt, wert) {
    const antwort = await api(`/api/objekte/${objekt.id}/objektleitung`, { method: 'PUT', body: { benutzerId: Number(wert) || null } })
    const person = leitungen.find((l) => l.id === Number(wert))
    setMeldung(antwort.success ? { text: person ? `✓ ${person.name} ist jetzt zuständig für ${objekt.name}.` : `✓ ${objekt.name} ist keine Objektleitung mehr zugeordnet.` } : { fehler: true, text: antwort.message })
    laden()
    kontext.aktualisieren()
  }

  return (
    <div className="seite cockpit">
      <Kopf titel="Objektleitungen">Jede Objektleitung ist genau einem Objekt zugeordnet und sieht ausschließlich dieses. Zur Auswahl stehen Personen ohne Objekt.</Kopf>
      {meldung && <div className={`meldung ${meldung.fehler ? 'meldung--fehler' : 'meldung--erfolg'}`} role="status" style={{ margin: 0 }}>{meldung.text}</div>}
      <section className="karte">
        <div className="tabelle-wrapper">
          <table>
            <thead><tr><th>Objekt</th><th>Objektleitung</th><th>E-Mail</th></tr></thead>
            <tbody>
              {kontext.objekte.map((o) => {
                const aktuell = leitungen.find((l) => l.objektId === o.id)
                return (
                  <tr key={o.id}>
                    <td><Link to={baueAdresse(o.pfad, 'uebersicht')}>{o.name}</Link></td>
                    <td>
                      <select value={aktuell?.id || ''} aria-label={`Objektleitung für ${o.name}`} onChange={(e) => zuweisen(o, e.target.value)}>
                        <option value="">– niemand –</option>
                        {aktuell && <option value={aktuell.id}>{aktuell.name}</option>}
                        {frei.map((l) => <option key={l.id} value={l.id}>{l.name} (frei)</option>)}
                      </select>
                    </td>
                    <td className="leise">{aktuell?.email || '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="leise">{frei.length ? `Frei: ${frei.map((l) => l.name).join(', ')}.` : 'Zurzeit ist keine Person frei. Legen Sie unten eine neue Objektleitung an oder entziehen Sie einer Person die Zuordnung.'}</p>
      </section>
      <NeueObjektleitung onAngelegt={(name) => { setMeldung({ text: `✓ ${name} wurde angelegt und kann einem Objekt zugeordnet werden.` }); laden() }} />
    </div>
  )
}

const LEER = { name: '', email: '', passwort: '' }

function Kontofelder({ form, setForm }) {
  const setze = (feld) => (e) => setForm({ ...form, [feld]: e.target.value })
  return (
    <div className="neues-objekt__felder">
      <label>Name*<input value={form.name} onChange={setze('name')} required /></label>
      <label>E-Mail*<input type="email" value={form.email} onChange={setze('email')} required /></label>
      <label>Startpasswort* (mindestens 8 Zeichen)<input value={form.passwort} onChange={setze('passwort')} minLength={8} required autoComplete="off" /></label>
    </div>
  )
}

function NeueObjektleitung({ onAngelegt }) {
  const [form, setForm] = useState(LEER)
  const [fehler, setFehler] = useState('')
  async function speichern(e) {
    e.preventDefault()
    const antwort = await api('/api/objektleitungen', { method: 'POST', body: form })
    if (!antwort.success) return setFehler(antwort.message)
    setFehler('')
    setForm(LEER)
    onAngelegt(form.name)
  }
  return (
    <form className="karte neues-objekt" onSubmit={speichern}>
      <h2>Neue Objektleitung</h2>
      {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
      <Kontofelder form={form} setForm={setForm} />
      <div className="zeile">
        <button className="btn btn--primaer">Anlegen</button>
        <span className="leise">Das Startpasswort ist persönlich zu übermitteln. Anmeldung unter {location.host.replace(/^[^.]+/, 'objekt')}.</span>
      </div>
    </form>
  )
}

// Neues Objekt, auf Wunsch gleich mit Objektleitung. Das LV liest danach die Objektleitung ein.
function Anlegen({ kontext }) {
  const navigate = useNavigate()
  const [leitungen, setLeitungen] = useState(null)
  const [form, setForm] = useState({ name: '', adresse: '', auftraggeber: '', planStart: '' })
  const [leitung, setLeitung] = useState('') // '' = später, 'neu' = neues Konto, sonst ID
  const [konto, setKonto] = useState(LEER)
  const [fehler, setFehler] = useState('')
  useEffect(() => { leseLeitungen(kontext).then(setLeitungen) }, [kontext.sicht])
  if (!leitungen) return <div className="laden">Lade …</div>
  const setze = (feld) => (e) => setForm({ ...form, [feld]: e.target.value })

  async function speichern(e) {
    e.preventDefault()
    let objektleitungId = Number(leitung) || null
    if (leitung === 'neu') {
      const neu = await api('/api/objektleitungen', { method: 'POST', body: konto })
      if (!neu.success) return setFehler(neu.message)
      objektleitungId = neu.id
      // Scheitert gleich das Objekt, gibt es das Konto schon: dann nur noch auswählen
      setLeitungen([...leitungen, { id: neu.id, name: konto.name, email: konto.email, objektId: null }])
      setLeitung(String(neu.id))
    }
    const antwort = await api('/api/objekte', { method: 'POST', body: { ...form, einheitId: kontext.einheit.id, objektleitungId } })
    if (!antwort.success) return setFehler(antwort.message)
    kontext.aktualisieren()
    navigate(baueAdresse(antwort.pfad, 'uebersicht'))
  }

  return (
    <div className="seite cockpit">
      <Kopf titel="Neues Objekt">Objekt anlegen und einer Objektleitung zuordnen. Das Leistungsverzeichnis wird anschließend von der Objektleitung eingelesen.</Kopf>
      <form className="karte neues-objekt" onSubmit={speichern}>
        {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
        <div className="neues-objekt__felder">
          <label>Name*<input value={form.name} onChange={setze('name')} required autoFocus /></label>
          <label>Adresse<input value={form.adresse} onChange={setze('adresse')} /></label>
          <label>Auftraggeber<input value={form.auftraggeber} onChange={setze('auftraggeber')} /></label>
          <label>Planungsbeginn<input type="date" value={form.planStart} onChange={setze('planStart')} /></label>
          <label>
            Objektleitung
            <select value={leitung} onChange={(e) => setLeitung(e.target.value)}>
              <option value="">später zuordnen</option>
              {leitungen.filter((l) => !l.objektId).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              <option value="neu">+ neue Objektleitung anlegen</option>
            </select>
          </label>
        </div>
        {leitung === 'neu' && <Kontofelder form={konto} setForm={setKonto} />}
        <div className="zeile"><button className="btn btn--primaer">Objekt anlegen</button></div>
      </form>
    </div>
  )
}
