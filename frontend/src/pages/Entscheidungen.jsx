import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum } from '../api'
import { mitSicht } from '../lib/adresse'
import { Kopf, Objektfilter, gewaehltesObjekt, mehrzahl, ohneCent, useFilter } from '../components/Leitung'
import { Segmente } from './Uebersicht'
import './Cockpit.css'

const FALL = {
  freigabe: {
    farbe: 'gelb',
    link: 'Mangel ansehen',
    titel: (f) => `Angebot über ${ohneCent(f.betrag)}: ${f.titel}`,
    text: (f) => `${f.anlage || 'ohne Anlage'} · über der Freigabegrenze von ${ohneCent(f.grenze)}`,
  },
  sv: {
    farbe: 'rot',
    link: 'Zum Objekt',
    titel: (f) => `SV-Prüfung ${f.anlage} seit ${mehrzahl(f.tage, 'Tag', 'Tagen')} überfällig`,
    text: (f) => (f.firma ? `beauftragt bei ${f.firma}` : 'keine Firma beauftragt'),
  },
  prueffall: {
    farbe: 'blau',
    link: 'Zum Objekt',
    titel: (f) => `Prüffall seit ${mehrzahl(f.tage, 'Tag', 'Tagen')} offen: ${f.titel}`,
    text: () => 'der Nachweis zählt erst nach erfolgter Zuordnung',
  },
}

// Hochgestufte Fälle mit genau einer Aktion je Fall: freigeben oder die Objektleitung erinnern.
// nurLesen: für die Niederlassung, die zusieht; entscheiden und erinnern tut die Bereichsleitung.
export function Fallliste({ faelle, ohneObjekt, onGeaendert, nurLesen, leer = '✓ Keine offenen Fälle.' }) {
  const [antworten, setAntworten] = useState({}) // schluessel → Antwort; der Fall bleibt mit Bestätigung stehen

  async function ausfuehren(f) {
    const antwort =
      f.art === 'freigabe'
        ? await api(`/api/maengel/${f.mangelId}/freigeben`, { method: 'POST' })
        : await api('/api/erinnerungen', { method: 'POST', body: f.terminId ? { terminId: f.terminId } : { protokollId: f.protokollId } })
    setAntworten((alt) => ({ ...alt, [f.schluessel]: antwort }))
    onGeaendert?.()
  }

  if (faelle.length === 0) return <div className="leer">{leer}</div>
  return (
    <ul className="faelle">
      {faelle.map((f) => {
        const texte = FALL[f.art]
        const antwort = antworten[f.schluessel]
        const offen = f.offen && !antwort?.success
        return (
          <li key={f.schluessel}>
            <span className={`faelle__punkt faelle__punkt--${offen ? texte.farbe : 'gruen'}`} />
            <div className="faelle__text">
              <strong>{texte.titel(f)}</strong>
              <div>{!ohneObjekt && `${f.objekt} · `}{texte.text(f)}</div>
              {!ohneObjekt && <div className="leise">Objektleitung: {f.objektleitung || 'nicht zugewiesen'}</div>}
              {antwort && !antwort.success && <div className="meldung meldung--fehler">{antwort.message}</div>}
            </div>
            <div className="zeile">
              {(f.art === 'freigabe' || !ohneObjekt) && <Link className="btn btn--klein" to={f.adresse}>{texte.link}</Link>}
              {nurLesen && f.art === 'freigabe' ? (
                <span className="chip chip--gelb">wartet auf die Bereichsleitung</span>
              ) : nurLesen && !f.erinnertAm ? null : offen && !nurLesen ? (
                <button className="btn btn--klein btn--primaer" onClick={() => ausfuehren(f)}>{f.art === 'freigabe' ? 'Freigeben' : 'Objektleitung erinnern'}</button>
              ) : (
                <span className="chip chip--gruen">✓ {antwort?.message || `erinnert am ${datum(f.erinnertAm)}`}</span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// Reiter „Entscheidungen“ der Bereichsleitung
export default function Entscheidungen({ kontext }) {
  const [suche, setze] = useFilter()
  const [daten, setDaten] = useState(null)
  useEffect(() => {
    api(mitSicht('/api/entscheidungen', kontext)).then(setDaten)
  }, [kontext.sicht])
  if (!daten) return <div className="laden">Lade Entscheidungen …</div>
  if (!daten.success) return <div className="seite"><div className="meldung meldung--fehler">{daten.message}</div></div>

  const { ziele } = daten
  const art = FALL[suche.get('art')] ? suche.get('art') : 'alle'
  const objekt = gewaehltesObjekt(kontext, suche)
  const erinnert = kontext.unterseite === 'erinnert'
  const liste = daten.entscheidungen.filter((f) => f.offen !== erinnert && (art === 'alle' || f.art === art) && (!objekt || f.objekt === objekt.name))
  return (
    <div className="seite cockpit">
      <Kopf titel={erinnert ? 'Schon erinnert' : 'Wartet auf Sie'}>
        {erinnert
          ? 'Fälle, zu denen bereits eine Erinnerung versandt wurde und die noch nicht gelöst sind. Nach 7 Tagen erscheinen sie erneut unter „Wartet auf Sie“.'
          : `Aufgeführt werden Fälle, die PROOFM nach festen Regeln eskaliert: überfällige SV-Prüfung, Angebot über ${ohneCent(ziele.freigabeGrenzeEur)}, Prüffall länger als ${mehrzahl(ziele.prueffallTage, 'Tag', 'Tage')} offen.`}
      </Kopf>
      <section className="karte">
        <div className="filter">
          <Segmente
            titel="Art"
            wert={art}
            optionen={[['alle', 'Alle'], ...(erinnert ? [] : [['freigabe', 'Freigaben']]), ['sv', 'SV-Prüfung überfällig'], ['prueffall', 'Prüffälle']]}
            onWahl={(w) => setze('art', w)}
          />
          <Objektfilter kontext={kontext} objekt={objekt} />
        </div>
        <Fallliste faelle={liste} onGeaendert={kontext.aktualisieren} leer={erinnert ? 'Keine Fälle mit versandter Erinnerung.' : '✓ Keine offenen Fälle in dieser Auswahl.'} />
      </section>
    </div>
  )
}
