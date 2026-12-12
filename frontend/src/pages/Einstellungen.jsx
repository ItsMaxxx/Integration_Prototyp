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

  const { user } = kontext.session
  const hauptrolle = user.ansichtId === user.ansichten[0].id
  const props = { e: daten.einstellungen, speichern, meldung, setMeldung }
  const titel = { vorwarnzeit: 'Vorwarnzeit', benachrichtigungen: 'Benachrichtigungen', startseite: 'Startseite', 'ziele-und-grenzen': 'Ziele und Grenzen' }[kontext.unterseite]
  return (
    <div className="seite einstellungen">
      <div className="seite__kopf">
        <div>
          <h1>{titel}</h1>
          <p className="untertitel">
            {kontext.unterseite === 'ziele-und-grenzen'
              ? 'Gelten für alle Objekte der Ebene. Ändern können sie die Bereichs- und die Niederlassungsleitung.'
              : `Persönliche Einstellungen von ${kontext.session.user?.name}. Sie gelten nur für Sie.`}
          </p>
        </div>
      </div>
      {kontext.unterseite === 'vorwarnzeit' && <Vorwarnzeit {...props} />}
      {kontext.unterseite === 'benachrichtigungen' && <Benachrichtigungen {...props} texte={daten.benachrichtigungen} mailAktiv={daten.mailAktiv} />}
      {kontext.unterseite === 'startseite' && !hauptrolle && (
        <section className="karte einstellungen__karte">
          <p>Nach „Ansicht als“ öffnet PROOFM immer die Übersicht der gewählten Ebene. Ihre Startseite gilt nach der Anmeldung und damit für Ihre erste Rolle. Wechseln Sie dorthin, um sie zu ändern.</p>
        </section>
      )}
      {kontext.unterseite === 'startseite' && hauptrolle && <Startseite {...props} objekte={kontext.objekte} heim={kontext.session.heim} />}
      {kontext.unterseite === 'ziele-und-grenzen' && <Ziele />}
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

function Benachrichtigungen({ e, texte, mailAktiv, speichern, meldung }) {
  const [werte, setWerte] = useState(e.benachrichtigungen)
  return (
    <section className="karte einstellungen__karte">
      <h2>Benachrichtigungen</h2>
      <p className="leise">{mailAktiv ? 'PROOFM schickt die E-Mails stündlich an Ihre Anmeldeadresse, jede Erinnerung genau einmal.' : 'PROOFM merkt sich Ihre Auswahl. E-Mails werden verschickt, sobald der Mailversand eingerichtet ist (SMTP_HOST).'}</p>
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

function Startseite({ e, objekte, heim, speichern, meldung }) {
  const optionen = [
    ...(heim === MEINE ? [] : [[`${heim}/uebersicht`, 'Übersicht Ihrer Ebene']]),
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

const ZIELE = [
  ['zielQuote', 'Ziel-Nachweisquote', '%', 'Linie im Verlauf der Cockpits'],
  ['freigabeGrenzeEur', 'Freigabegrenze für Angebote', '€', 'Darüber gibt die Bereichsleitung frei'],
  ['eingreifenUnter', 'Eingreifen ab Nachweisquote unter', '%', 'Objekte darunter stehen auf „eingreifen“'],
  ['prueffallTage', 'Prüffall hochstufen nach', 'Tagen', 'Länger offene Fälle landen bei der Bereichsleitung'],
]

// Ziele je Einheit; ein leeres Feld übernimmt den Wert der Ebene darüber
function Ziele() {
  const [daten, setDaten] = useState(null)
  useEffect(() => { api('/api/ziele').then(setDaten) }, [])
  if (!daten) return <div className="laden">Lade Ziele …</div>
  if (!daten.einheiten?.length) return <section className="karte"><div className="leer">Für Ihre Objekte sind noch keine Ziele hinterlegt.</div></section>
  return daten.einheiten.map((einheit) => <Zielkarte key={einheit.id} einheit={einheit} aenderbar={daten.aenderbar} />)
}

function Zielkarte({ einheit, aenderbar }) {
  const alsText = (werte) => Object.fromEntries(ZIELE.map(([k]) => [k, werte[k] ?? '']))
  const [form, setForm] = useState(alsText(einheit.eigene))
  const [gilt, setGilt] = useState(einheit.gilt)
  const [meldung, setMeldung] = useState(null)

  async function speichern(ev) {
    ev.preventDefault()
    const antwort = await api(`/api/ziele/${einheit.id}`, { method: 'PUT', body: form })
    if (antwort.success) setGilt(antwort.gilt)
    setMeldung(antwort.success ? { text: '✓ Gespeichert. Gilt ab sofort in allen Cockpits.' } : { fehler: true, text: antwort.message })
  }

  return (
    <form className="karte einstellungen__karte" onSubmit={speichern}>
      <h2>{einheit.name}</h2>
      {ZIELE.map(([k, titel, zeichen, text]) => (
        <label key={k} className="einstellungen__ziel">
          <span><strong>{titel}</strong><br /><span className="leise">{text}</span></span>
          <span className="zeile">
            <input
              inputMode="numeric"
              value={aenderbar ? form[k] : gilt[k].toLocaleString('de-DE')}
              placeholder={`${gilt[k].toLocaleString('de-DE')} (übernommen)`}
              disabled={!aenderbar}
              onChange={(ev) => { setForm({ ...form, [k]: ev.target.value }); setMeldung(null) }}
            />
            {zeichen}
          </span>
        </label>
      ))}
      {aenderbar && (
        <div className="zeile">
          <button className="btn btn--primaer">Speichern</button>
          <span className="leise">Leer lassen, um den Wert der Ebene darüber zu übernehmen.</span>
        </div>
      )}
      <Rueckmeldung meldung={meldung} />
    </form>
  )
}
