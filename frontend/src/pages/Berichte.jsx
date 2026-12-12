import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, datum, monatsname, zyklusText } from '../api'
import { baueAdresse } from '../lib/adresse'
import { ART, mangelStatusText, vergabeText } from '../begriffe'
import './Berichte.css'

// Berichte als Druckansicht: „Als PDF speichern“ öffnet den Druckdialog des Browsers, gedruckt wird nur das Blatt.
//   …/berichte/monatsbericht/2026-11    für Auftraggeber und Property Management
//   …/berichte/anlagenblatt/az-0417     eine Seite je Anlage für den Ordner vor Ort
export default function Berichte({ kontext }) {
  const [suche] = useSearchParams()
  // Oberhalb des Objekts steht das gewählte Objekt als Filter in der Adresse
  const objekt = kontext.objekt
    ? kontext.objekte.find((o) => o.id === kontext.objekt.id)
    : kontext.objekte.find((o) => o.slug === suche.get('objekt')) || kontext.objekte[0]
  if (!objekt) return <div className="seite"><div className="leer">Noch kein Objekt angelegt.</div></div>
  const Seite = kontext.unterseite === 'anlagenblatt' ? Anlagenblatt : Monatsbericht
  return <Seite key={objekt.id} kontext={kontext} objekt={objekt} />
}

const vormonat = () => {
  const d = new Date()
  const v = new Date(d.getFullYear(), d.getMonth() - 1, 1)
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}`
}

function Werkzeuge({ titel, text, kontext, objekt, children }) {
  const navigate = useNavigate()
  return (
    <div className="seite__kopf nicht-drucken">
      <div>
        <h1>{titel}</h1>
        <p className="untertitel">{text}</p>
      </div>
      <div className="zeile">
        {!kontext.objekt && (
          <select aria-label="Objekt" value={objekt.slug} onChange={(e) => navigate(baueAdresse(kontext.basis, 'berichte', kontext.unterseite, null, { objekt: e.target.value }))}>
            {kontext.objekte.map((o) => <option key={o.id} value={o.slug}>{o.name}</option>)}
          </select>
        )}
        {children}
        <button className="btn btn--primaer" onClick={() => window.print()}>Als PDF speichern</button>
      </div>
    </div>
  )
}

function Blattkopf({ niederlassung, titel, children }) {
  return (
    <header className="blatt__kopf">
      <div>
        {niederlassung && <div className="blatt__leise">{niederlassung}</div>}
        <h2>{titel}</h2>
        <div className="blatt__leise">{children}</div>
      </div>
      <div className="blatt__logo">✓ PROOFM</div>
    </header>
  )
}

const STAND = {
  fristgerecht: (t) => `${datum(t.nachgewiesen_am)}, fristgerecht`,
  verspaetet: (t) => `${datum(t.nachgewiesen_am)}, verspätet`,
  klaerung: () => 'Bericht liegt vor, Zuordnung in Klärung',
  fehlt: () => 'Nachweis fehlt',
  offen: () => 'noch nicht fällig',
}

function Termintabelle({ termine }) {
  return (
    <table>
      <thead><tr><th>Anlage</th><th>Pflicht</th><th>Frist</th><th>Nachweis</th></tr></thead>
      <tbody>
        {termine.map((t) => (
          <tr key={t.id}>
            <td>{t.anlage}</td>
            <td>{ART[t.art]}</td>
            <td>{datum(t.faellig_am)}</td>
            <td className={t.stand === 'fehlt' ? 'blatt__fehlt' : ''}>{STAND[t.stand](t)}{t.maengel > 0 && `, ${t.maengel} ${t.maengel === 1 ? 'Mangel' : 'Mängel'}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Monatsbericht({ kontext, objekt }) {
  const navigate = useNavigate()
  const [bericht, setBericht] = useState(null)
  const [fehler, setFehler] = useState('')
  const monat = kontext.kennung || vormonat()
  useEffect(() => {
    api(`/api/berichte/monat?objektId=${objekt.id}&monat=${monat}`).then((d) => (d.success ? setBericht(d.bericht) : setFehler(d.message)))
  }, [objekt.id, monat])

  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!bericht) return <div className="laden">Lade Bericht …</div>
  const nachgewiesen = bericht.termine.filter((t) => ['fristgerecht', 'verspaetet'].includes(t.stand)).length
  const monate = bericht.monate.includes(monat) ? bericht.monate : [monat, ...bericht.monate]

  return (
    <div className="seite">
      <Werkzeuge titel="Monatsbericht" text={`Für Auftraggeber und Property Management. Stand der Daten: ${datum(bericht.stand)}.`} kontext={kontext} objekt={objekt}>
        <select
          aria-label="Monat"
          value={monat}
          onChange={(e) => navigate(baueAdresse(kontext.basis, 'berichte', 'monatsbericht', e.target.value, kontext.objekt ? null : { objekt: objekt.slug }))}
        >
          {monate.map((m) => <option key={m} value={m}>{monatsname(m, true)}</option>)}
        </select>
      </Werkzeuge>

      <article className="blatt">
        <Blattkopf niederlassung={bericht.niederlassung} titel={`Monatsbericht ${monatsname(monat, true)}`}>
          {[bericht.objekt.name, bericht.objekt.adresse, bericht.objekt.auftraggeber && `für ${bericht.objekt.auftraggeber}`].filter(Boolean).join(' · ')}
        </Blattkopf>

        <dl className="blatt__zahlen">
          <div><dt>Nachweisquote am {datum(bericht.stichtag)}</dt><dd>{bericht.quote === null ? '–' : `${bericht.quote} %`}</dd></div>
          <div><dt>Termine im {monatsname(monat, true)}</dt><dd>{bericht.termine.length}</dd></div>
          <div><dt>davon nachgewiesen</dt><dd>{nachgewiesen}</dd></div>
          <div><dt>offene Mängel</dt><dd>{bericht.maengel.length}</dd></div>
        </dl>

        <h3>Wartungen und Prüfungen mit Frist im {monatsname(monat, true)}</h3>
        {bericht.termine.length === 0 ? <p>In diesem Monat war nichts fällig.</p> : <Termintabelle termine={bericht.termine} />}

        {bericht.rueckstand.length > 0 && (
          <>
            <h3>Noch offen aus früheren Monaten</h3>
            <Termintabelle termine={bericht.rueckstand} />
          </>
        )}

        <h3>Offene Mängel</h3>
        {bericht.maengel.length === 0 ? (
          <p>Keine offenen Mängel.</p>
        ) : (
          <table>
            <thead><tr><th>Nummer</th><th>Mangel</th><th>Stand</th><th>Frist</th></tr></thead>
            <tbody>
              {bericht.maengel.map((m) => (
                <tr key={m.id}><td className="blatt__nummer">{m.nummer}</td><td>{m.anlage ? `${m.anlage}: ` : ''}{m.beschreibung}</td><td>{mangelStatusText(m.status)}</td><td>{datum(m.frist)}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        <h3>Ausblick bis {datum(bericht.ausblickBis)}</h3>
        {bericht.ausblick.length === 0 ? (
          <p>Keine SV-Prüfung steht an, alle Leistungen sind beauftragt.</p>
        ) : (
          <table>
            <thead><tr><th>Anlage</th><th>Pflicht</th><th>Frist</th><th>Beauftragt</th></tr></thead>
            <tbody>
              {bericht.ausblick.map((t) => <tr key={t.id}><td>{t.anlage}</td><td>{ART[t.art]}</td><td>{datum(t.faellig_am)}</td><td>{t.firma || 'noch offen'}</td></tr>)}
            </tbody>
          </table>
        )}
        <footer className="blatt__leise">Erstellt mit PROOFM am {datum(bericht.stand)}{bericht.objekt.objektleitung ? ` · Objektleitung ${bericht.objekt.objektleitung}` : ''}</footer>
      </article>
    </div>
  )
}

function Anlagenblatt({ kontext, objekt }) {
  const navigate = useNavigate()
  const [anlagen, setAnlagen] = useState(null)
  const [anlage, setAnlage] = useState(null)
  useEffect(() => { api(`/api/objekte/${objekt.id}`).then((d) => setAnlagen(d.objekt?.anlagen || [])) }, [objekt.id])
  const gewaehlt = anlagen && (kontext.kennung ? anlagen.find((a) => a.slug === kontext.kennung) : anlagen[0])
  useEffect(() => {
    if (gewaehlt) api(`/api/anlagen/${gewaehlt.id}`).then((d) => setAnlage(d.anlage))
  }, [gewaehlt?.id])

  if (!anlagen) return <div className="laden">Lade Anlagen …</div>
  if (!gewaehlt) {
    return <div className="seite"><section className="karte"><div className="leer">{anlagen.length ? 'Diese Anlage gibt es in dem Objekt nicht.' : 'Dieses Objekt hat noch keine Anlagen.'}</div></section></div>
  }
  if (anlage?.id !== gewaehlt.id) return <div className="laden">Lade Anlagenblatt …</div>

  const naechster = (l) => l.termine.find((t) => t.status === 'offen')
  const grenze = new Date()
  grenze.setMonth(grenze.getMonth() - 24)
  const ab = grenze.toISOString().slice(0, 10)
  const nachweise = anlage.leistungen
    .flatMap((l) => l.termine.filter((t) => t.status === 'nachgewiesen' && t.nachgewiesen_am >= ab))
    .sort((a, b) => b.nachgewiesen_am.localeCompare(a.nachgewiesen_am))
  const stammdaten = [
    ['Equipment-Nr.', anlage.equipment_nr], ['Hersteller', anlage.hersteller], ['Baujahr', anlage.baujahr], ['Standort', anlage.standort],
    ['Prüforganisation', anlage.pruforganisation], ['Ansprechpartner', anlage.ansprechpartner],
  ]

  return (
    <div className="seite">
      <Werkzeuge titel="Anlagenblatt" text="Eine Seite je Anlage, zum Abheften im Ordner vor Ort und für Begehungen mit dem Sachverständigen." kontext={kontext} objekt={objekt}>
        <select
          aria-label="Anlage"
          value={gewaehlt.slug}
          onChange={(e) => navigate(baueAdresse(kontext.basis, 'berichte', 'anlagenblatt', e.target.value, kontext.objekt ? null : { objekt: objekt.slug }))}
        >
          {anlagen.map((a) => <option key={a.id} value={a.slug}>{a.bezeichnung}</option>)}
        </select>
      </Werkzeuge>

      <article className="blatt">
        <Blattkopf titel={anlage.bezeichnung}>{[objekt.name, objekt.adresse].filter(Boolean).join(' · ')}</Blattkopf>
        <dl className="blatt__stammdaten">
          {stammdaten.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '–'}</dd></div>)}
        </dl>

        <h3>Pflichten</h3>
        <table>
          <thead><tr><th>Pflicht</th><th>Grundlage</th><th>Turnus</th><th>Ausführung</th><th>Nächste Frist</th></tr></thead>
          <tbody>
            {anlage.leistungen.map((l) => (
              <tr key={l.id}>
                <td>{ART[l.art]}<div className="blatt__leise">{l.leistung}</div></td>
                <td>{l.norm || '–'}</td>
                <td>{zyklusText(l.zyklus_monate)}</td>
                <td>{l.nachunternehmer_firma || l.kostenstelle ? vergabeText(l) : 'noch offen'}</td>
                <td className={naechster(l)?.ampel === 'rot' ? 'blatt__fehlt' : ''}>{datum(naechster(l)?.faellig_am)}{naechster(l)?.ampel === 'rot' && ', überfällig'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>Nachweise der letzten 24 Monate</h3>
        {nachweise.length === 0 ? (
          <p>Noch keine Nachweise in PROOFM.</p>
        ) : (
          <table>
            <thead><tr><th>Durchgeführt</th><th>Pflicht</th><th>Durch</th><th>Mängel</th></tr></thead>
            <tbody>
              {nachweise.map((t) => {
                const maengel = anlage.maengel.filter((m) => m.protokoll_id === t.protokoll_id)
                return (
                  <tr key={t.id}>
                    <td>{datum(t.nachgewiesen_am)}</td>
                    <td>{ART[t.art]}</td>
                    <td>{t.vergeben ? vergabeText(t) : '–'}</td>
                    <td>{maengel.length === 0 ? 'keine' : maengel.map((m) => `${m.nummer}, ${mangelStatusText(m.status)}`).join('; ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <footer className="blatt__leise">Für den Ordner vor Ort. Gedruckt aus PROOFM am {datum(new Date().toISOString())}.</footer>
      </article>
    </div>
  )
}
