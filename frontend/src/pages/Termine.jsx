import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum, monatsname } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, BEGRIFFE, vergabeText } from '../begriffe'
import Ampel from '../components/Ampel'
import InfoTipp from '../components/InfoTipp'
import { ALTER, Legende } from '../components/Diagramme'
import { isoDatum, mehrzahl, useFilter } from '../components/Leitung'
import { Segmente } from './Uebersicht'

const TEXTE = {
  vorschau: ['Vorschau', 'Anstehende Wartungen und SV-Prüfungen, sortiert nach Frist. Überfälliges steht unter „Überfällig“.'],
  ueberfaellig: ['Überfällig', 'Frist abgelaufen, kein Nachweis. Das am längsten Überfällige steht oben.'],
  'beauftragung-offen': ['Beauftragung offen', 'Termine ohne Firma oder Kostenstelle. Gelb: Die Vorwarnzeit läuft, jetzt beauftragen.'],
  jahresplan: ['Jahresplan', 'Alle Termine des Objekts, auch die nachgewiesenen, mit Link zum Nachweis. Geplant wird 24 Monate im Voraus.'],
}

const ZEITRAEUME = [3, 6, 9, 12]

// Heute und heute in n Monaten als lokales Datum; am Monatsende wie plusMonate im Backend (31.01. + 1 → 28.02.)
const heute = () => isoDatum(new Date())
function inMonaten(n) {
  const d = new Date()
  const letzter = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()
  return isoDatum(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), letzter)))
}
const svAnzahl = (liste) => liste.filter((t) => t.art === 'sv_pruefung').length
const gewerkVon = (t) => t.gewerk || 'ohne Gewerk'
// Altersklasse eines überfälligen Termins (Grenzen wie kennzahlen.ALTERSGRENZEN im Backend)
const alterVon = (t) => ALTER.find((a) => a.schluessel === (-t.rest_tage <= 30 ? 'bis30' : -t.rest_tage <= 90 ? 'bis90' : 'ueber90'))

// Termine: Vorschau, Überfällig, Beauftragung offen, Jahresplan. Alle Filter stehen in der Adresse, auch der
// Fälligkeitsmonat (?monat=JJJJ-MM), auf den die Säulen der Übersicht springen.
export default function Termine({ kontext }) {
  const [termine, setTermine] = useState(null)
  const [suche, setze] = useFilter()
  const objektId = kontext.objekt?.id
  const seite = kontext.unterseite

  useEffect(() => {
    api(mitSicht('/api/termine', kontext)).then((d) => setTermine(d.termine || []))
  }, [kontext.sicht])

  if (!termine) return <div className="laden">Lade Termine …</div>

  const objekte = kontext.objekte
  const monate = ZEITRAEUME.includes(Number(suche.get('monate'))) ? Number(suche.get('monate')) : 6
  const art = suche.get('art') || 'alle'
  const stand = suche.get('stand') || 'alle'
  const gewerk = suche.get('gewerk')
  const monat = /^\d{4}-\d{2}$/.test(suche.get('monat') || '') ? suche.get('monat') : null
  // Jahresplan braucht ein Objekt; oberhalb des Objekts ist das erste vorausgewählt
  const filterObjekt = objektId ? null : objekte.find((o) => o.slug === suche.get('objekt')) || (seite === 'jahresplan' ? objekte[0] : null)

  let liste = termine.filter(
    (t) =>
      (!gewerk || gewerkVon(t) === gewerk) &&
      (!filterObjekt || t.objekt_id === filterObjekt.id) &&
      (!monat || t.faellig_am.startsWith(monat)) &&
      (art === 'alle' || (art === 'sv' ? t.art === 'sv_pruefung' : t.art === 'wartung')),
  )
  if (seite === 'vorschau') {
    // Ein gewählter Monat gilt unabhängig vom Zeitraum
    liste = liste.filter((t) => t.status === 'offen' && t.faellig_am >= heute() && (monat || t.faellig_am <= inMonaten(monate)))
    if (stand === 'jetzt') liste = liste.filter((t) => t.ampel === 'gelb')
    if (stand === 'beauftragt') liste = liste.filter((t) => t.vergeben)
  } else if (seite === 'ueberfaellig') {
    liste = liste.filter((t) => t.ampel === 'rot')
  } else if (seite === 'beauftragung-offen') {
    // „Jetzt beauftragen“ zählt wie die Kachel der Übersicht alle Termine in der Vorwarnzeit, auch jenseits von 12 Monaten
    liste = liste.filter((t) => t.status === 'offen' && !t.vergeben && t.faellig_am >= heute() && (stand === 'jetzt' ? t.ampel === 'gelb' : t.faellig_am <= inMonaten(12)))
  }
  liste.sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))

  const pfadVon = Object.fromEntries(objekte.map((o) => [o.id, o.pfad]))
  const standOptionen = {
    vorschau: [['alle', 'Alle'], ['jetzt', 'Jetzt beauftragen'], ['beauftragt', 'Beauftragt']],
    'beauftragung-offen': [['alle', 'Alle der nächsten 12 Monate'], ['jetzt', 'Jetzt beauftragen']],
  }[seite]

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
          {seite === 'vorschau' && !monat && (
            <Segmente titel="Zeitraum" wert={String(monate)} optionen={ZEITRAEUME.map((m) => [String(m), `${m} Monate`])} onWahl={(w) => setze('monate', w, '6')} />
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
              {[...new Set(termine.map(gewerkVon))].sort().map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          {standOptionen && <Segmente titel="Stand" wert={stand} optionen={standOptionen} onWahl={(w) => setze('stand', w)} />}
          {monat && (
            <span className="chip">
              Fällig im {monatsname(monat, true)}
              <button type="button" className="textknopf" onClick={() => setze('monat', null)} aria-label="Monatsfilter aufheben" title="Monatsfilter aufheben"> ✕</button>
            </span>
          )}
        </div>
        <p>{kernsatz(seite, liste, { monat, monate, stand })}</p>
        {seite === 'ueberfaellig' && liste.length > 0 && <JeGewerk termine={liste} gewerk={gewerk} setze={setze} />}
        {liste.length === 0 ? (
          <div className="leer">{seite === 'ueberfaellig' ? '✓ In der gewählten Auswahl ist nichts überfällig.' : 'Keine Termine für diese Auswahl.'}</div>
        ) : (
          <Terminliste termine={liste} mitObjekt={!objektId && !filterObjekt} pfadVon={pfadVon} jahresplan={seite === 'jahresplan'} />
        )}
        <p className="leise">Die Adresse enthält die Filter; die Ansicht lässt sich speichern oder weitergeben.</p>
      </section>
    </div>
  )
}

// Kernaussage über der Liste, passend zur Unterseite und Auswahl
function kernsatz(seite, liste, { monat, monate, stand }) {
  const n = liste.length
  const sv = `davon ${mehrzahl(svAnzahl(liste), 'SV-Prüfung', 'SV-Prüfungen')}`
  const wann = monat ? `im ${monatsname(monat, true)}` : `in den nächsten ${monate} Monaten`
  if (seite === 'vorschau') {
    if (n === 0) return `${wann[0].toUpperCase()}${wann.slice(1)} ist für diese Auswahl kein offener Termin fällig.`
    const frei = liste.filter((t) => !t.vergeben)
    const jetzt = frei.filter((t) => t.ampel === 'gelb').length
    const auftrag = stand === 'beauftragt' ? 'alle beauftragt' : frei.length === 0 ? 'alle beauftragt' : `${frei.length} noch nicht beauftragt, davon ${jetzt} in der Vorwarnzeit`
    return `${mehrzahl(n, 'Termin ist', 'Termine sind')} ${wann} fällig, ${sv}; ${auftrag}.`
  }
  if (seite === 'ueberfaellig') {
    if (n === 0) return 'Kein Termin mit abgelaufener Frist und fehlendem Nachweis.'
    const alt = liste.filter((t) => -t.rest_tage > 90).length
    return `${mehrzahl(n, 'Termin', 'Termine')} mit abgelaufener Frist und fehlendem Nachweis, ${sv}; ${alt} seit über 90 Tagen.`
  }
  if (seite === 'beauftragung-offen') {
    if (n === 0) return stand === 'jetzt' ? 'Kein Termin in der Vorwarnzeit ist unbeauftragt.' : 'Alle Termine der nächsten 12 Monate sind beauftragt.'
    if (stand === 'jetzt') return `${mehrzahl(n, 'Termin', 'Termine')} in der Vorwarnzeit ohne Firma oder Kostenstelle, ${sv}. Diese jetzt beauftragen.`
    const jetzt = liste.filter((t) => t.ampel === 'gelb').length
    return `${mehrzahl(n, 'Termin', 'Termine')} der nächsten 12 Monate ohne Firma oder Kostenstelle, ${sv}; ${jetzt} davon in der Vorwarnzeit.`
  }
  return `${mehrzahl(n, 'Termin', 'Termine')}, ${sv}.`
}

// Überfällige Termine je Gewerk nach Altersklassen; das Gewerk filtert die Liste darunter
function JeGewerk({ termine, gewerk, setze }) {
  const zeilen = [...new Set(termine.map(gewerkVon))]
    .map((name) => ({ name, eigene: termine.filter((t) => gewerkVon(t) === name) }))
    .sort((a, b) => b.eigene.length - a.eigene.length || a.name.localeCompare(b.name, 'de'))
  return (
    <>
      <Legende segmente={ALTER} zusatz={<span className="leise">Dauer seit Fristablauf</span>} />
      <div className="tabelle-wrapper" style={{ marginBottom: '1rem' }}>
        <table>
          <thead>
            <tr>
              <th>Gewerk</th>
              <th className="zahlspalte">Überfällig</th>
              {ALTER.map((a) => <th key={a.schluessel} className="zahlspalte"><span className={`diagramm__farbe diagramm__farbe--${a.klasse}`} /> {a.name}</th>)}
              <th className="zahlspalte">Davon SV-Prüfungen</th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map((z) => (
              <tr key={z.name}>
                <td>
                  {gewerk ? z.name : <button type="button" className="textknopf" onClick={() => setze('gewerk', z.name)} title={`Nur ${z.name} zeigen`}>{z.name}</button>}
                </td>
                <td className="zahlspalte"><strong>{z.eigene.length}</strong></td>
                {ALTER.map((a) => <td key={a.schluessel} className="zahlspalte">{z.eigene.filter((t) => alterVon(t) === a).length}</td>)}
                <td className={`zahlspalte ${svAnzahl(z.eigene) ? 'text-rot' : ''}`}>{svAnzahl(z.eigene)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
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
            <tr key={m} className="monatszeile"><td colSpan={spalten}>{monatsname(m, true)} <span className="leise">· {mehrzahl(imMonat.length, 'Termin', 'Termine')}</span></td></tr>,
            ...imMonat.map((t) => (
              <tr key={t.id}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {t.ampel === 'rot' && <span className={`diagramm__farbe diagramm__farbe--${alterVon(t).klasse}`} title={`Altersklasse: ${alterVon(t).name}`} style={{ marginRight: '0.4rem' }} />}
                  <Ampel farbe={t.ampel} text={t.ampel === 'rot' ? `${-t.rest_tage} Tage überfällig` : undefined} titel={t.ampel === 'grau' && t.warn_ab ? `Beauftragen ab ${t.warn_ab.split('-').reverse().join('.')}` : undefined} />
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
