import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, datum, monatsname } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, BEGRIFFE, vergabeText } from '../begriffe'
import Ampel from '../components/Ampel'
import InfoTipp from '../components/InfoTipp'
import { Segmente } from './Uebersicht'

const TEXTE = {
  vorschau: ['Vorschau', 'Anstehende Wartungen und SV-Prüfungen, sortiert nach Frist. Überfälliges steht unter „Überfällig“.'],
  ueberfaellig: ['Überfällig', 'Frist abgelaufen, kein Nachweis. Das am längsten Überfällige steht oben.'],
  'beauftragung-offen': ['Beauftragung offen', 'Alle Termine der nächsten 12 Monate ohne Firma oder Kostenstelle. Gelb heißt: innerhalb Ihrer Vorwarnzeit, jetzt beauftragen.'],
  jahresplan: ['Jahresplan', 'Alle Termine eines Objekts im Planungshorizont, auch die nachgewiesenen, mit Link zum Nachweis.'],
}

// Termine: Vorschau, Überfällig, Beauftragung offen, Jahresplan. Alle Filter stehen in der Adresse.
export default function Termine({ kontext }) {
  const [termine, setTermine] = useState(null)
  const [suche, setSuche] = useSearchParams()
  const objektId = kontext.objekt?.id
  const seite = kontext.unterseite

  useEffect(() => {
    api(mitSicht('/api/termine', kontext)).then((d) => setTermine(d.termine || []))
  }, [kontext.sicht])

  if (!termine) return <div className="laden">Lade Termine …</div>

  const objekte = kontext.objekte
  const setze = (schluessel, wert, standard = 'alle') => {
    const neu = new URLSearchParams(suche)
    if (!wert || wert === standard) neu.delete(schluessel)
    else neu.set(schluessel, wert)
    setSuche(neu, { replace: true })
  }
  const monate = Number(suche.get('monate')) || 6
  const art = suche.get('art') || 'alle'
  const stand = suche.get('stand') || 'alle'
  const gewerk = suche.get('gewerk')
  // Jahresplan braucht ein Objekt; oberhalb des Objekts ist das erste vorausgewählt
  const filterObjekt = objektId ? null : objekte.find((o) => o.slug === suche.get('objekt')) || (seite === 'jahresplan' ? objekte[0] : null)

  const heute = new Date().toISOString().slice(0, 10)
  const bis = (m) => {
    const d = new Date()
    d.setMonth(d.getMonth() + m)
    return d.toISOString().slice(0, 10)
  }
  let liste = termine.filter(
    (t) => (!gewerk || (t.gewerk || 'ohne Gewerk') === gewerk) && (!filterObjekt || t.objekt_id === filterObjekt.id) && (art === 'alle' || (art === 'sv' ? t.art === 'sv_pruefung' : t.art === 'wartung')),
  )
  if (seite === 'vorschau') {
    liste = liste.filter((t) => t.status === 'offen' && t.faellig_am >= heute && t.faellig_am <= bis(monate))
    if (stand === 'jetzt') liste = liste.filter((t) => t.ampel === 'gelb')
    if (stand === 'beauftragt') liste = liste.filter((t) => t.vergeben)
  } else if (seite === 'ueberfaellig') {
    liste = liste.filter((t) => t.ampel === 'rot')
  } else if (seite === 'beauftragung-offen') {
    liste = liste.filter((t) => t.status === 'offen' && !t.vergeben && t.faellig_am >= heute && t.faellig_am <= bis(12))
  }
  liste.sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))

  const pfadVon = Object.fromEntries(objekte.map((o) => [o.id, o.pfad]))
  const sv = liste.filter((t) => t.art === 'sv_pruefung').length

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>{TEXTE[seite][0]}</h1>
          <p className="untertitel">{TEXTE[seite][1]}</p>
        </div>
      </div>
      <section className="karte">
        <div className="filter">
          {seite === 'vorschau' && (
            <Segmente titel="Zeitraum" wert={String(monate)} optionen={[3, 6, 9, 12].map((m) => [String(m), `${m} Monate`])} onWahl={(w) => setze('monate', w, '6')} />
          )}
          {!objektId && (
            <Segmente
              titel="Objekt"
              wert={filterObjekt?.slug || 'alle'}
              optionen={[...(seite === 'jahresplan' ? [] : [['alle', 'Alle Objekte']]), ...objekte.map((o) => [o.slug, o.name])]}
              onWahl={(w) => setze('objekt', w)}
            />
          )}
          <Segmente titel="Leistung" wert={art} optionen={[['alle', 'SV-Prüfung und Wartung'], ['sv', 'nur SV-Prüfung'], ['wartung', 'nur Wartung']]} onWahl={(w) => setze('art', w)} />
          <label className="filter__wahl">
            Gewerk
            <select value={gewerk || 'alle'} onChange={(e) => setze('gewerk', e.target.value)}>
              <option value="alle">Alle Gewerke</option>
              {[...new Set(termine.map((t) => t.gewerk || 'ohne Gewerk'))].sort().map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          {seite === 'vorschau' && (
            <Segmente titel="Stand" wert={stand} optionen={[['alle', 'Alle'], ['jetzt', 'jetzt beauftragen'], ['beauftragt', 'beauftragt']]} onWahl={(w) => setze('stand', w)} />
          )}
        </div>
        <p className="leise">
          {liste.length} {liste.length === 1 ? 'Termin' : 'Termine'}, davon {sv} SV-Prüfungen. Die Adresse enthält die Filter, Sie können die Ansicht speichern oder weiterschicken.
        </p>
        {liste.length === 0 ? (
          <div className="leer">{seite === 'ueberfaellig' ? '✓ Nichts überfällig.' : 'Keine Termine für diese Auswahl.'}</div>
        ) : (
          <Terminliste termine={liste} mitObjekt={!objektId && !filterObjekt} pfadVon={pfadVon} jahresplan={seite === 'jahresplan'} />
        )}
      </section>
    </div>
  )
}

// Termine nach Monat gruppiert; die Anlage ist ein Link zur Anlagenseite
export function Terminliste({ termine, mitObjekt, pfadVon, jahresplan = false }) {
  const monate = []
  for (const t of termine) {
    const m = t.faellig_am.slice(0, 7)
    if (!monate.length || monate[monate.length - 1].m !== m) monate.push({ m, termine: [] })
    monate[monate.length - 1].termine.push(t)
  }
  const spalten = 5 + (mitObjekt ? 1 : 0)
  return (
    <div className="tabelle-wrapper">
      <table>
        <thead>
          <tr>
            <th>Stand</th>
            <th>Frist</th>
            <th>Anlage und Leistung</th>
            {mitObjekt && <th>Objekt</th>}
            <th>Vergabe <InfoTipp text={BEGRIFFE.vergabe.erklaerung} /></th>
            <th>{jahresplan ? 'Nachweis' : 'Pos.'}</th>
          </tr>
        </thead>
        <tbody>
          {monate.map(({ m, termine: imMonat }) => [
            <tr key={m} className="monatszeile"><td colSpan={spalten}>{monatsname(m, true)}</td></tr>,
            ...imMonat.map((t) => (
              <tr key={t.id}>
                <td>
                  <Ampel farbe={t.ampel} text={t.ampel === 'grau' && t.vergeben ? 'beauftragt' : t.ampel === 'rot' ? `${-t.rest_tage} Tage überfällig` : undefined} />
                </td>
                <td>{datum(t.faellig_am)}</td>
                <td>
                  <Link to={`${pfadVon[t.objekt_id]}/anlagen/${t.anlage_slug}`}>{t.anlage}</Link>
                  <div className="leise">{ART[t.art]}{t.leistung ? ` · ${t.leistung}` : ''}</div>
                </td>
                {mitObjekt && <td className="leise">{t.objekt_name}</td>}
                <td>
                  {t.vergeben ? vergabeText(t) : <Link to={baueAdresse(pfadVon[t.objekt_id], 'anlagen', 'vergabe')}>vergeben …</Link>}
                </td>
                <td>
                  {jahresplan ? (
                    t.protokoll_id ? <a href={`/api/protokolle/${t.protokoll_id}/datei`} target="_blank" rel="noreferrer">vom {datum(t.nachgewiesen_am)}</a> : <span className="leise">–</span>
                  ) : (
                    t.pos_nr || '–'
                  )}
                </td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  )
}
