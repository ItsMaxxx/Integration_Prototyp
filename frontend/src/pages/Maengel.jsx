import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum, euro } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { MANGEL_STUFEN, mangelStatusText } from '../begriffe'
import { Objektfilter, gewaehltesObjekt, mehrzahl, useFilter } from '../components/Leitung'
import './Maengel.css'

const FILTER = {
  offen: { titel: 'Offene Mängel', passt: (m) => m.status !== 'nachpruefung', leer: '✓ Keine offenen Mängel.' },
  freigabe: { titel: 'Warten auf Freigabe', passt: (m) => m.status === 'freigabe', leer: '✓ Kein Angebot wartet auf Freigabe.' },
  erheblich: { titel: 'Erhebliche Mängel', passt: (m) => istErheblich(m) && m.status !== 'nachpruefung', leer: '✓ Kein erheblicher Mangel offen.' },
  erledigt: { titel: 'Erledigte Mängel', passt: (m) => m.status === 'nachpruefung', leer: 'Noch kein Mangel abgeschlossen.' },
  alle: { titel: 'Alle Mängel', passt: () => true, leer: 'Noch keine Mängel.' },
}
const KATEGORIEN = ['ohne Einstufung', 'geringer Mangel', 'erheblicher Mangel', 'VdS-Kategorie']

const heute = () => new Date().toISOString().slice(0, 10)
export const istErheblich = (m) => m.kategorie === 'erheblicher Mangel'
export const istUeberfaellig = (m) => m.frist && m.frist < heute() && !['behoben', 'freimeldung', 'nachpruefung'].includes(m.status)

// Zählsatz über der Liste, nur aus den geladenen Mängeln
function zaehlsatz(liste) {
  const ueberfaellig = liste.filter(istUeberfaellig).length
  const satz = mehrzahl(liste.length, 'Mangel', 'Mängel')
  return ueberfaellig ? `${satz}, davon ${ueberfaellig} mit überschrittener Frist.` : `${satz}, keiner mit überschrittener Frist.`
}

export function MangelChip({ status }) {
  const stufe = MANGEL_STUFEN.findIndex(([id]) => id === status)
  return <span className={`chip ${stufe >= 6 ? 'chip--gruen' : stufe >= 3 ? 'chip--blau' : 'chip--gelb'}`}>{mangelStatusText(status)}</span>
}

// Mängel aus Berichten als Folgeaufgaben, vom Prüfbericht bis zur bestandenen Nachprüfung.
// Links die Liste, rechts der gewählte Mangel. Jeder hat eine eigene Adresse (…/maengel/offen/M-2026-0141).
export default function Maengel({ kontext }) {
  const [suche, setze] = useFilter()
  const [maengel, setMaengel] = useState(null)
  const filter = FILTER[kontext.unterseite]
  const laden = () => api(mitSicht('/api/maengel', kontext)).then((d) => setMaengel(d.maengel || []))
  useEffect(() => { laden() }, [kontext.sicht])

  if (!maengel) return <div className="laden">Lade Mängel …</div>
  // Die Leitung filtert nach Objekt; die Objektleitung hat nur eines
  const istLeitung = kontext.session.user?.rolle !== 'objektleitung'
  const objekt = istLeitung ? gewaehltesObjekt(kontext, suche) : null
  // Für die Leitung wartet nur, was über der Freigabegrenze liegt und noch nicht freigegeben ist
  const passt = istLeitung && kontext.unterseite === 'freigabe' ? (m) => m.wartet_auf_leitung : filter.passt
  const liste = maengel.filter((m) => passt(m) && (!objekt || m.objekt_id === objekt.id))
  const aktuell = kontext.kennung ? maengel.find((m) => m.nummer === kontext.kennung) : liste[0]
  const adresse = (m) => baueAdresse(kontext.basis, 'maengel', kontext.unterseite, m.nummer, { bereich: kontext.bereichWahl?.slug, objekt: objekt?.slug })
  const geaendert = () => {
    laden()
    kontext.aktualisieren()
  }

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>{filter.titel}</h1>
          <p className="untertitel">Meldet ein Bericht einen Defekt, legt PROOFM einen Mangel an. Er läuft bis zur Nachprüfung durch sieben Schritte.</p>
        </div>
      </div>
      {istLeitung && <div className="filter" style={{ marginBottom: 0 }}><Objektfilter kontext={kontext} objekt={objekt} /></div>}
      {kontext.kennung && !aktuell && <div className="meldung meldung--info">Einen Mangel {kontext.kennung} gibt es hier nicht.</div>}
      {liste.length === 0 && !aktuell ? (
        <section className="karte"><div className="leer">{filter.leer}</div></section>
      ) : (
        <div className="maengel">
          <nav className="maengel__liste" aria-label={filter.titel}>
            <p className="leise">{zaehlsatz(liste)}</p>
            {liste.map((m) => (
              <Link key={m.id} to={adresse(m)} className={`mangel-eintrag ${m.id === aktuell?.id ? 'mangel-eintrag--aktiv' : ''}`} aria-current={m.id === aktuell?.id ? 'true' : undefined}>
                <strong>{m.beschreibung}</strong>
                <span className="leise">{[m.anlage || 'noch keiner Anlage zugeordnet', !kontext.objekt && m.objekt_name].filter(Boolean).join(' · ')}</span>
                <span className="zeile">
                  <MangelChip status={m.status} />
                  {m.wartet_auf_leitung && <span className="chip chip--gelb">wartet auf {m.bereichsleitung?.name || 'Bereichsleitung'}</span>}
                  {m.frist && <span className={istUeberfaellig(m) ? 'text-rot' : 'leise'}>bis {datum(m.frist)}{istUeberfaellig(m) && ' · überfällig'}</span>}
                </span>
              </Link>
            ))}
            {aktuell && !liste.includes(aktuell) && <p className="leise">{aktuell.nummer} gehört nicht zu dieser Liste, wird aber rechts gezeigt.</p>}
          </nav>
          {aktuell && <Mangel key={aktuell.id} id={aktuell.id} kontext={kontext} onGeaendert={geaendert} />}
        </div>
      )}
    </div>
  )
}

function Mangel({ id, kontext, onGeaendert }) {
  const [mangel, setMangel] = useState(null)
  const [fehler, setFehler] = useState('')
  const [betrag, setBetrag] = useState('')
  const uebernehmen = (m) => {
    setMangel(m)
    setBetrag(m.angebot_eur === null ? '' : String(m.angebot_eur).replace('.', ','))
  }
  useEffect(() => {
    api(`/api/maengel/${id}`).then((d) => (d.success ? uebernehmen(d.mangel) : setFehler(d.message)))
  }, [id])

  async function sende(pfad, optionen) {
    const antwort = await api(pfad, optionen)
    if (!antwort.success) {
      setFehler(antwort.message)
      return false
    }
    setFehler('')
    uebernehmen(antwort.mangel)
    onGeaendert()
    return true
  }
  const aendere = (body) => sende(`/api/maengel/${id}`, { method: 'PATCH', body })

  if (!mangel) return <section className="karte">{fehler ? <div className="meldung meldung--fehler">{fehler}</div> : <div className="laden">Lade Mangel …</div>}</section>

  const stufe = MANGEL_STUFEN.findIndex(([s]) => s === mangel.status)
  const abgeschlossen = stufe === MANGEL_STUFEN.length - 1
  const istLeitung = kontext.session.user?.rolle !== 'objektleitung'
  const angebotOffen = stufe <= 2
  const eingabe = betrag.trim() === '' ? null : Number(betrag.replace(/\./g, '').replace(',', '.'))
  const betragGeaendert = eingabe !== mangel.angebot_eur
  const anlagePfad = !istLeitung && mangel.anlage_slug && kontext.objekte.find((o) => o.id === mangel.objekt_id)?.pfad

  // „Weiter“ speichert eine eben eingetippte Angebotssumme gleich mit
  async function weiter() {
    if (angebotOffen && betragGeaendert && !(await aendere({ angebotEur: eingabe }))) return
    aendere({ status: MANGEL_STUFEN[stufe + 1][0] })
  }

  return (
    <section className="karte mangel">
      <div>
        <div className="leise">
          {mangel.nummer} · {mangel.anlage || 'noch keiner Anlage zugeordnet'} · aus <a href={`/api/protokolle/${mangel.protokoll_id}/datei`} target="_blank" rel="noreferrer">{mangel.protokoll_datei}</a>
        </div>
        <h2>{mangel.beschreibung}</h2>
      </div>

      <ol className="mangel__kette" aria-label="Statuskette">
        {MANGEL_STUFEN.map(([s, name], i) => (
          <li key={s} className={i < stufe || abgeschlossen ? 'mangel__stufe--fertig' : i === stufe ? 'mangel__stufe--aktuell' : ''} aria-current={i === stufe ? 'step' : undefined}>{name}</li>
        ))}
      </ol>

      {mangel.wartet_auf_leitung && (
        <div className="banner banner--gelb">
          <span>
            <strong>
              Wartet auf Freigabe {mangel.bereichsleitung ? <>durch {mangel.bereichsleitung.name} (Bereichsleitung{mangel.bereichsleitung.email && <>, <a href={`mailto:${mangel.bereichsleitung.email}`}>{mangel.bereichsleitung.email}</a></>})</> : 'der Bereichsleitung'}.
            </strong>{' '}
            Das Angebot über {euro(mangel.angebot_eur)} liegt über der Grenze von {euro(mangel.freigabe_grenze_eur)}.
            {!mangel.bereichsleitung && ' Für diesen Bereich ist keine Bereichsleitung hinterlegt.'}
          </span>
          {kontext.leitung === 'bereich' && <button className="btn btn--primaer" onClick={() => sende(`/api/maengel/${id}/freigeben`, { method: 'POST' })}>Freigeben</button>}
        </div>
      )}
      {mangel.freigegeben_am && <div className="leise">✓ Freigegeben am {datum(mangel.freigegeben_am)}{mangel.freigegeben_von_name ? ` von ${mangel.freigegeben_von_name}` : ''}</div>}

      {istLeitung && fehler && <div className="meldung meldung--fehler" role="alert">{fehler}</div>}
      {istLeitung ? (
        <dl className="mangel__angaben">
          {[
            ['Objekt', mangel.objekt_name],
            ['Verantwortlich', mangel.verantwortlich || 'noch offen'],
            ['Frist zur Behebung', istUeberfaellig(mangel) ? <>{datum(mangel.frist)} <span className="text-rot">· überfällig</span></> : datum(mangel.frist)],
            ['Einstufung', mangel.kategorie || 'noch offen'],
            ['Angebotssumme', euro(mangel.angebot_eur)],
          ].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      ) : (
        <>
          <div className="mangel__felder">
            <label>
              Verantwortlich
              <input defaultValue={mangel.verantwortlich || ''} placeholder="Person oder Firma" onBlur={(e) => e.target.value !== (mangel.verantwortlich || '') && aendere({ verantwortlich: e.target.value })} />
            </label>
            <label>
              Frist zur Behebung
              <input type="date" defaultValue={mangel.frist || ''} onBlur={(e) => e.target.value !== (mangel.frist || '') && aendere({ frist: e.target.value })} />
              {istUeberfaellig(mangel) && <span className="text-rot">überfällig</span>}
            </label>
            <label>
              Einstufung
              <select value={mangel.kategorie || ''} onChange={(e) => aendere({ kategorie: e.target.value })}>
                <option value="">noch offen</option>
                {KATEGORIEN.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label>
              Angebotssumme in €
              <input
                value={betrag}
                inputMode="decimal"
                placeholder={stufe < 2 ? 'sobald das Angebot vorliegt' : ''}
                disabled={!angebotOffen}
                onChange={(e) => setBetrag(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && betragGeaendert && aendere({ angebotEur: eingabe })}
              />
            </label>
          </div>
          {angebotOffen && betragGeaendert && (
            <div className="zeile">
              <button className="btn btn--klein" onClick={() => aendere({ angebotEur: eingabe })}>Angebotssumme speichern</button>
              {mangel.freigegeben_am && <span className="leise">Die Freigabe gilt nur für den bisherigen Betrag und verfällt dann.</span>}
            </div>
          )}

          {fehler && <div className="meldung meldung--fehler" role="alert">{fehler}</div>}
          <div className="zeile">
            {abgeschlossen ? (
              <span className="chip chip--gruen">✓ Abgeschlossen: Nachprüfung bestanden</span>
            ) : (
              <button className="btn btn--primaer" onClick={weiter} disabled={mangel.wartet_auf_leitung}>Weiter: {MANGEL_STUFEN[stufe + 1][1]}</button>
            )}
            {stufe > 0 && <button className="btn" onClick={() => aendere({ status: MANGEL_STUFEN[stufe - 1][0] })}>Schritt zurück</button>}
            {anlagePfad && <Link className="btn" to={`${anlagePfad}/anlagen/${mangel.anlage_slug}`}>Zur Anlage</Link>}
          </div>
        </>
      )}

      <div>
        <h3>Verlauf</h3>
        <ul className="mangel__verlauf">
          {mangel.historie.map((h) => (
            <li key={h.id}><span className="leise">{datum(h.am)}</span> {h.notiz}{h.benutzer_name ? <span className="leise"> · {h.benutzer_name}</span> : null}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}
