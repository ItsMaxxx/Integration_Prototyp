import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum, monatsname } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, vergabeText } from '../begriffe'
import { Kopf, Objektfilter, Zeilenname, gewaehltesObjekt, gruppen, isoDatum, mehrzahl, nachBereich, useFilter } from '../components/Leitung'
import { Segmente } from './Uebersicht'
import './Cockpit.css'

// Termine für die Leitung: Summen je Objekt statt einzelner Termine, in der Niederlassung je Bereich. Mit gewähltem Objekt
// Summen je Gewerk und darunter die Termine. Überfälliges ist die Ausnahme: Es steht immer einzeln da, beim Bereich mit
// „Objektleitung erinnern“.
export default function TermineLeitung({ kontext }) {
  const [suche, setze] = useFilter()
  const [termine, setTermine] = useState(null)
  useEffect(() => {
    api(mitSicht('/api/termine', kontext)).then((d) => setTermine(d.termine || []))
  }, [kontext.sicht])
  if (!termine) return <div className="laden">Lade Termine …</div>

  const objekt = gewaehltesObjekt(kontext, suche)
  const art = suche.get('art') || 'alle'
  const gewerk = suche.get('gewerk') || 'alle'
  const gewerkVon = (t) => t.gewerk || 'ohne Gewerk'
  const offen = termine.filter(
    (t) =>
      t.status === 'offen' &&
      (!objekt || t.objekt_id === objekt.id) &&
      (gewerk === 'alle' || gewerkVon(t) === gewerk) &&
      (art === 'alle' || (art === 'sv' ? t.art === 'sv_pruefung' : t.art === 'wartung')),
  )
  const Seite = { ueberfaellig: Ueberfaellig, 'beauftragung-offen': Vergabe }[kontext.unterseite] || Vorschau
  // Zeilen der Summentabellen: die Gewerke des gewählten Objekts, sonst Objekte bzw. Bereiche
  const zeilen = objekt
    ? [...new Set(termine.filter((t) => t.objekt_id === objekt.id).map(gewerkVon))].sort().map((name) => ({ name, passt: (t) => gewerkVon(t) === name }))
    : gruppen(kontext).map((g) => ({ ...g, passt: (t) => g.ids.includes(t.objekt_id) }))
  const spalte = objekt ? 'Gewerk' : nachBereich(kontext) ? 'Bereich' : 'Objekt'

  const filter = (
    <>
      <Objektfilter kontext={kontext} objekt={objekt} />
      <Segmente titel="Leistung" wert={art} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={(w) => setze('art', w)} />
      <label className="filter__wahl">
        Gewerk
        <select value={gewerk} onChange={(e) => setze('gewerk', e.target.value)}>
          <option value="alle">Alle Gewerke</option>
          {[...new Set(termine.map(gewerkVon))].sort().map((g) => <option key={g}>{g}</option>)}
        </select>
      </label>
    </>
  )
  return <Seite kontext={kontext} offen={offen} objekt={objekt} zeilen={zeilen} spalte={spalte} filter={filter} suche={suche} setze={setze} />
}

const heute = () => isoDatum(new Date())
const inMonaten = (n) => {
  const d = new Date()
  return isoDatum(new Date(d.getFullYear(), d.getMonth() + n, d.getDate()))
}
const svAnzahl = (liste) => liste.filter((t) => t.art === 'sv_pruefung').length

function Vorschau({ offen, objekt, zeilen, spalte, filter, suche, setze }) {
  const anzahl = [3, 6, 12].includes(Number(suche.get('monate'))) ? Number(suche.get('monate')) : 6
  const jetzt = new Date()
  const monate = Array.from({ length: anzahl }, (_, i) => isoDatum(new Date(jetzt.getFullYear(), jetzt.getMonth() + i, 1)).slice(0, 7))
  const anstehend = offen.filter((t) => t.faellig_am >= heute() && monate.includes(t.faellig_am.slice(0, 7)))
  const ohneVergabe = anstehend.filter((t) => !t.vergeben).length

  return (
    <div className="seite cockpit">
      <Kopf titel={objekt ? `Vorschau ${objekt.name}` : 'Vorschau'}>
        {mehrzahl(anstehend.length, 'Termin steht', 'Termine stehen')} in {anzahl} Monaten an, davon {mehrzahl(svAnzahl(anstehend), 'SV-Prüfung', 'SV-Prüfungen')}.{' '}
        {ohneVergabe === 0 ? 'Alles ist beauftragt.' : `${mehrzahl(ohneVergabe, 'Termin ist', 'Termine sind')} noch nicht beauftragt.`}
      </Kopf>
      <section className="karte">
        <div className="filter">
          <Segmente titel="Zeitraum" wert={String(anzahl)} optionen={[3, 6, 12].map((m) => [String(m), `${m} Monate`])} onWahl={(w) => setze('monate', w, '6')} />
          {filter}
        </div>
        <div className="tabelle-wrapper">
          <table className="plan">
            <thead>
              <tr>
                <th>{spalte}</th>
                {monate.map((m) => <th key={m} className="zahlspalte">{monatsname(m)}</th>)}
                <th className="zahlspalte">Summe</th>
                <th className="zahlspalte">SV</th>
                <th className="zahlspalte">nicht beauftragt</th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map((z) => {
                const eigene = anstehend.filter(z.passt)
                const frei = eigene.filter((t) => !t.vergeben).length
                return (
                  <tr key={z.name}>
                    <td><Zeilenname zeile={z} /></td>
                    {monate.map((m) => <Monatszelle key={m} termine={eigene.filter((t) => t.faellig_am.startsWith(m))} />)}
                    <td className="zahlspalte"><strong>{eigene.length}</strong></td>
                    <td className="zahlspalte">{svAnzahl(eigene)}</td>
                    <td className={`zahlspalte ${frei ? 'text-gelb' : ''}`}>{frei}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="leise">
          <span className="plan__luecke">Gelb</span> heißt: In dem Monat ist etwas noch nicht beauftragt.
          {!objekt && (spalte === 'Bereich' ? ' Ein Klick auf einen Bereich zeigt seine Objekte.' : ' Ein Klick auf ein Objekt zeigt seine Gewerke und Termine.')}
        </p>
      </section>
      {objekt && <Einzeltermine titel={`Termine in ${objekt.name}`} termine={anstehend} />}
    </div>
  )
}

function Monatszelle({ termine }) {
  const luecke = termine.filter((t) => !t.vergeben).length
  return (
    <td className="zahlspalte">
      {termine.length === 0 ? (
        <span className="plan__leer">·</span>
      ) : (
        <span className={luecke ? 'plan__luecke' : ''} title={luecke ? `${luecke} davon nicht beauftragt` : undefined}>{termine.length}</span>
      )}
    </td>
  )
}

function Vergabe({ offen, objekt, zeilen, spalte, filter }) {
  const bald = inMonaten(6)
  const frei = offen
    .filter((t) => !t.vergeben && t.faellig_am >= heute() && t.faellig_am <= inMonaten(12))
    .sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))
  return (
    <div className="seite cockpit">
      <Kopf titel={objekt ? `Beauftragung offen: ${objekt.name}` : 'Beauftragung offen'}>
        {frei.length === 0
          ? 'In den nächsten 12 Monaten ist alles beauftragt.'
          : `${mehrzahl(frei.length, 'Termin', 'Termine')} der nächsten 12 Monate ohne Firma oder Kostenstelle. Beauftragen kann die Objektleitung.`}
      </Kopf>
      <section className="karte">
        <div className="filter">{filter}</div>
        <div className="tabelle-wrapper">
          <table>
            <thead>
              <tr>
                <th>{spalte}</th>
                <th className="zahlspalte">in 6 Monaten</th>
                <th className="zahlspalte">in 12 Monaten</th>
                <th className="zahlspalte">davon SV</th>
                <th>Nächste Frist</th>
                {!objekt && <th>Gewerke</th>}
              </tr>
            </thead>
            <tbody>
              {zeilen.map((z) => {
                const eigene = frei.filter(z.passt)
                const dringend = eigene.filter((t) => t.faellig_am <= bald).length
                return (
                  <tr key={z.name}>
                    <td><Zeilenname zeile={z} /></td>
                    <td className={`zahlspalte ${dringend ? 'text-gelb' : ''}`}>{dringend}</td>
                    <td className="zahlspalte">{eigene.length}</td>
                    <td className="zahlspalte">{svAnzahl(eigene)}</td>
                    <td>{eigene.length ? datum(eigene[0].faellig_am) : '–'}</td>
                    {!objekt && <td className="leise">{[...new Set(eigene.map((t) => t.gewerk || 'ohne Gewerk'))].join(', ') || '–'}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      {objekt && <Einzeltermine titel="Diese Termine sind offen" termine={frei} />}
    </div>
  )
}

function Einzeltermine({ titel, termine }) {
  return (
    <section className="karte">
      <h2>{titel}</h2>
      {termine.length === 0 ? (
        <div className="leer">Keine Termine in dieser Auswahl.</div>
      ) : (
        <div className="tabelle-wrapper">
          <table>
            <thead><tr><th>Frist</th><th>Anlage und Leistung</th><th>Ausführung</th></tr></thead>
            <tbody>
              {[...termine].sort((a, b) => a.faellig_am.localeCompare(b.faellig_am)).map((t) => (
                <tr key={t.id}>
                  <td>{datum(t.faellig_am)}</td>
                  <td>{t.anlage}<div className="leise">{ART[t.art]}{t.leistung ? ` · ${t.leistung}` : ''}</div></td>
                  <td className={t.vergeben ? '' : 'text-gelb'}>{t.vergeben ? vergabeText(t) : 'noch nicht beauftragt'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Ueberfaellig({ kontext, offen, objekt, zeilen, spalte, filter }) {
  const [erinnert, setErinnert] = useState({}) // terminId → Datum der letzten Erinnerung
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    api(mitSicht('/api/erinnerungen', kontext)).then((d) => {
      const neu = {}
      for (const e of d.erinnerungen || []) if (e.termin_id && !(neu[e.termin_id] > e.gesendet_am)) neu[e.termin_id] = e.gesendet_am
      setErinnert(neu)
    })
  }, [kontext.sicht])

  const rot = offen.filter((t) => t.faellig_am < heute()).sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))
  const betroffen = zeilen
    .map((z) => ({ ...z, eigene: rot.filter(z.passt) }))
    .filter((z) => z.eigene.length)
    .sort((a, b) => b.eigene.length - a.eigene.length)
  const pfadVon = (id) => kontext.objekte.find((o) => o.id === id)?.pfad || kontext.basis

  async function erinnern(t) {
    const antwort = await api('/api/erinnerungen', { method: 'POST', body: { terminId: t.id } })
    setFehler(antwort.success ? '' : antwort.message)
    if (antwort.success) setErinnert((alt) => ({ ...alt, [t.id]: heute() }))
    kontext.aktualisieren()
  }

  return (
    <div className="seite cockpit">
      <Kopf titel={objekt ? `Überfällig: ${objekt.name}` : 'Überfällig'}>
        {rot.length === 0
          ? 'Nichts überfällig.'
          : `Bei ${mehrzahl(rot.length, 'Termin', 'Terminen')} ist die Frist abgelaufen und es fehlt der Nachweis, davon ${mehrzahl(svAnzahl(rot), 'SV-Prüfung', 'SV-Prüfungen')}.`}
      </Kopf>
      <section className="karte">
        <div className="filter">{filter}</div>
        {betroffen.length === 0 ? (
          <div className="leer">✓ Nichts überfällig in dieser Auswahl.</div>
        ) : (
          <div className="tabelle-wrapper">
            <table>
              <thead><tr><th>{spalte}</th><th className="zahlspalte">Überfällig</th><th className="zahlspalte">davon SV</th><th className="zahlspalte">Ältester Fall</th></tr></thead>
              <tbody>
                {betroffen.map((z) => (
                  <tr key={z.name}>
                    <td><Zeilenname zeile={z} /></td>
                    <td className="zahlspalte">{z.eigene.length}</td>
                    <td className={`zahlspalte ${svAnzahl(z.eigene) ? 'text-rot' : ''}`}>{svAnzahl(z.eigene)}</td>
                    <td className="zahlspalte">{mehrzahl(-z.eigene[0].rest_tage, 'Tag', 'Tage')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {rot.length > 0 && (
        <section className="karte">
          <h2>Die Fälle, der älteste zuerst</h2>
          {kontext.leitung === 'niederlassung' && <p className="leise">An die Objektleitung erinnert die Bereichsleitung. „Erinnert“ zeigt, dass sie es getan hat.</p>}
          {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
          <div className="tabelle-wrapper">
            <table>
              <thead><tr><th>Seit</th>{!objekt && <th>Objekt</th>}<th>Anlage und Leistung</th><th>Ausführung</th><th></th></tr></thead>
              <tbody>
                {rot.map((t) => (
                  <tr key={t.id}>
                    <td className="text-rot">{mehrzahl(-t.rest_tage, 'Tag', 'Tagen')}</td>
                    {!objekt && <td><Link to={baueAdresse(pfadVon(t.objekt_id), 'uebersicht')}>{t.objekt_name}</Link></td>}
                    <td>{t.anlage}<div className="leise">{ART[t.art]} · Frist {datum(t.faellig_am)}</div></td>
                    <td>{vergabeText(t)}</td>
                    <td className="zahlspalte">
                      {erinnert[t.id] ? (
                        <span className="chip chip--gruen">✓ erinnert am {datum(erinnert[t.id])}</span>
                      ) : (
                        kontext.leitung === 'bereich' && <button className="btn btn--klein" onClick={() => erinnern(t)}>Objektleitung erinnern</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
