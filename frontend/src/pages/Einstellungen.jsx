import { useEffect, useState } from 'react'
import { api } from '../api'
import { MEINE } from '../lib/adresse'
import { BEGRIFFE } from '../begriffe'
import './Einstellungen.css'

// Persönliche Einstellungen: Vorwarnzeit, Benachrichtigungen, Startseite. Sie gelten nur für die angemeldete Person.
export default function Einstellungen({ kontext }) {
  const [daten, setDaten] = useState(null)
  const [meldung, setMeldung] = useState(null)

  useEffect(() => { api('/api/einstellungen').then(setDaten) }, [])
  if (!daten) return <div className="laden">Lade Einstellungen …</div>

  async function speichern(aenderung, erfolg) {
    const antwort = await api('/api/einstellungen', { method: 'PUT', body: aenderung })
    if (!antwort.success) return setMeldung({ fehler: true, text: antwort.message })
    setDaten({ ...daten, einstellungen: antwort.einstellungen })
    setMeldung({ text: erfolg(antwort.einstellungen) })
    kontext.aktualisieren()
  }

  const props = { e: daten.einstellungen, speichern, meldung, setMeldung }
  const titel = { vorwarnzeit: 'Vorwarnzeit', benachrichtigungen: 'Benachrichtigungen', startseite: 'Startseite' }[kontext.unterseite]
  return (
    <div className="seite einstellungen">
      <div className="seite__kopf">
        <div>
          <h1>{titel}</h1>
          <p className="untertitel">Persönliche Einstellungen von {kontext.session.user?.name}. Sie gelten nur für Sie.</p>
        </div>
      </div>
      {kontext.unterseite === 'vorwarnzeit' && <Vorwarnzeit {...props} />}
      {kontext.unterseite === 'benachrichtigungen' && <Benachrichtigungen {...props} texte={daten.benachrichtigungen} />}
      {kontext.unterseite === 'startseite' && <Startseite {...props} objekte={kontext.objekte} />}
    </div>
  )
}

function Rueckmeldung({ meldung }) {
  if (!meldung) return null
  return <div className={`meldung ${meldung.fehler ? 'meldung--fehler' : 'meldung--erfolg'}`} role="status">{meldung.text}</div>
}

function Vorwarnzeit({ e, speichern, meldung, setMeldung }) {
  const [monate, setMonate] = useState(e.vorwarnungMonate)
  const [wartung, setWartung] = useState(e.vorwarnungWartungMonate)
  const [wirkung, setWirkung] = useState(null)

  // Vorschau der Wirkung, bevor gespeichert wird
  useEffect(() => {
    const t = setTimeout(() => {
      api(`/api/einstellungen/wirkung?monate=${monate}${wartung ? `&wartung=${wartung}` : ''}`).then((d) => d.success && setWirkung(d))
    }, 200)
    return () => clearTimeout(t)
  }, [monate, wartung])

  const aendern = (wert) => { setMonate(Math.min(24, Math.max(1, wert))); setMeldung(null) }
  const geaendert = monate !== e.vorwarnungMonate || wartung !== e.vorwarnungWartungMonate

  return (
    <section className="karte einstellungen__karte">
      <h2>Vorwarnzeit</h2>
      <div className="zeile">
        <div className="stepper" role="group" aria-label="Vorwarnzeit in Monaten">
          <button type="button" className="btn" onClick={() => aendern(monate - 1)} aria-label="Einen Monat weniger" disabled={monate <= 1}>−</button>
          <output className="stepper__wert" aria-live="polite">{monate}</output>
          <button type="button" className="btn" onClick={() => aendern(monate + 1)} aria-label="Einen Monat mehr" disabled={monate >= 24}>+</button>
        </div>
        <span>Monate vor der Frist</span>
        {monate !== e.standardVorwarnung && (
          <button type="button" className="btn btn--klein" onClick={() => aendern(e.standardVorwarnung)}>Auf Standard ({e.standardVorwarnung}) zurücksetzen</button>
        )}
      </div>
      {wirkung && (
        <p className="einstellungen__wirkung">
          Mit {monate} {monate === 1 ? 'Monat' : 'Monaten'}{wartung ? ` (Wartungen ${wartung})` : ''} sind {wirkung.gelb} {wirkung.gelb === 1 ? 'Termin' : 'Termine'} in Ihren Objekten gelb, davon {wirkung.svPruefungen} SV-Prüfungen.
        </p>
      )}
      <p className="leise">{BEGRIFFE.vorwarnzeit.erklaerung} Was schon vergeben ist, wird nie gelb.</p>

      <label className="einstellungen__check">
        <input type="checkbox" checked={wartung !== null} onChange={(ev) => setWartung(ev.target.checked ? Math.min(3, monate) : null)} />
        Für Wartungen eine kürzere Vorwarnzeit verwenden
      </label>
      {wartung !== null && (
        <div className="zeile">
          <span>Wartungen:</span>
          {[1, 2, 3].filter((m) => m <= monate).map((m) => (
            <label key={m} className="einstellungen__radio">
              <input type="radio" name="wartung" checked={wartung === m} onChange={() => setWartung(m)} /> {m} {m === 1 ? 'Monat' : 'Monate'}
            </label>
          ))}
          <span className="leise">vor der Frist</span>
        </div>
      )}

      <details className="einstellungen__regeln">
        <summary>Was gilt, wenn mehreres eingestellt ist</summary>
        <ol>
          <li>Eine Anlage hat eine eigene Vorwarnzeit (Anlage › Leistung): die gilt.</li>
          <li>Sonst gilt Ihre Einstellung hier.</li>
          <li>Ohne beides gilt der Standard von {e.standardVorwarnung} Monaten.</li>
        </ol>
        <p className="leise">Bei Leistungen mit kürzerem Turnus als der Vorwarnzeit warnt PROOFM ab der letzten planmäßigen Durchführung.</p>
      </details>

      <div className="zeile">
        <button
          className="btn btn--primaer"
          disabled={!geaendert}
          onClick={() => speichern({ vorwarnungMonate: monate, vorwarnungWartungMonate: wartung }, (neu) => `✓ Gespeichert. Ampel und Vorschau rechnen ab jetzt mit ${neu.vorwarnungMonate} Monaten.`)}
        >
          Speichern
        </button>
      </div>
      <Rueckmeldung meldung={meldung} />
    </section>
  )
}

function Benachrichtigungen({ e, texte, speichern, meldung }) {
  const [werte, setWerte] = useState(e.benachrichtigungen)
  return (
    <section className="karte einstellungen__karte">
      <h2>Benachrichtigungen</h2>
      <p className="leise">PROOFM merkt sich Ihre Auswahl. E-Mails werden verschickt, sobald der Mailversand eingerichtet ist.</p>
      {Object.entries(texte).map(([k, b]) => (
        <label key={k} className="einstellungen__check einstellungen__check--block">
          <input type="checkbox" checked={werte[k]} onChange={(ev) => setWerte({ ...werte, [k]: ev.target.checked })} />
          <span><strong>{b.titel}</strong><br /><span className="leise">{b.text}</span></span>
        </label>
      ))}
      <div className="zeile">
        <button className="btn btn--primaer" onClick={() => speichern({ benachrichtigungen: werte }, () => '✓ Benachrichtigungen gespeichert.')}>Speichern</button>
      </div>
      <Rueckmeldung meldung={meldung} />
    </section>
  )
}

function Startseite({ e, objekte, speichern, meldung }) {
  const optionen = [
    [`${MEINE}/uebersicht`, 'Meine Objekte › Übersicht'],
    [`${MEINE}/termine/vorschau?monate=6`, 'Termine › Vorschau 6 Monate'],
    [`${MEINE}/termine/beauftragung-offen`, 'Termine › Beauftragung offen'],
    [`${MEINE}/nachweise/prueffaelle`, 'Nachweise › Prüffälle'],
    [`${MEINE}/nachweise/eingang`, 'Nachweise › Eingang'],
    ...objekte.map((o) => [`${o.pfad}/uebersicht`, `${o.name} › Übersicht`]),
  ]
  const [wahl, setWahl] = useState(e.startseite)
  const eigene = !optionen.some(([pfad]) => pfad === wahl)
  return (
    <section className="karte einstellungen__karte">
      <h2>Startseite</h2>
      <p className="leise">Diese Seite öffnet PROOFM nach der Anmeldung. Jede Ansicht hat eine eigene Adresse, auch mit Filtern; Sie können also auch eine kopierte Adresse eintragen.</p>
      {optionen.map(([pfad, titel]) => (
        <label key={pfad} className="einstellungen__radio einstellungen__radio--block">
          <input type="radio" name="startseite" checked={wahl === pfad} onChange={() => setWahl(pfad)} />
          <span>{titel}<br /><code className="leise">{pfad}</code></span>
        </label>
      ))}
      <label className="einstellungen__radio einstellungen__radio--block">
        <input type="radio" name="startseite" checked={eigene} onChange={() => setWahl(eigene ? wahl : '/')} />
        <span>
          Eigene Adresse
          <input value={eigene ? wahl : ''} placeholder="/meine-objekte/termine/vorschau?monate=12&art=sv" onChange={(ev) => setWahl(ev.target.value.replace(/^https?:\/\/[^/]+/, ''))} />
        </span>
      </label>
      <div className="zeile">
        <button className="btn btn--primaer" onClick={() => speichern({ startseite: wahl }, () => '✓ Startseite gespeichert.')}>Speichern</button>
      </div>
      <Rueckmeldung meldung={meldung} />
    </section>
  )
}
