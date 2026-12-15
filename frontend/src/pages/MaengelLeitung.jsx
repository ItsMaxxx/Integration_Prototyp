import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { MANGEL_STUFEN } from '../begriffe'
import { Kopf, Objektfilter, Zeilenname, gewaehltesObjekt, gruppen, mehrzahl, nachBereich, ohneCent, useFilter } from '../components/Leitung'
import Maengel, { istErheblich, istUeberfaellig } from './Maengel'
import './Cockpit.css'
import './MaengelLeitung.css'

// Mängel für die Leitung: Summen je Objekt, in der Niederlassung je Bereich. Einzeln nur, was sie angeht: Angebote zur
// Freigabe (Bereich) und erhebliche Mängel. Der Statusfilter (?status=) wirkt als Querfilter auf die Summen.
export default function MaengelLeitung({ kontext }) {
  return kontext.unterseite.startsWith('nach-') ? <NachObjekt kontext={kontext} /> : <Maengel kontext={kontext} />
}

function NachObjekt({ kontext }) {
  const [suche, setze] = useFilter()
  const [alle, setAlle] = useState(null)
  useEffect(() => {
    api(mitSicht('/api/maengel', kontext)).then((d) => setAlle(d.maengel || []))
  }, [kontext.sicht])
  if (!alle) return <div className="laden">Lade Mängel …</div>

  const objekt = gewaehltesObjekt(kontext, suche)
  const offen = alle.filter((m) => m.status !== 'nachpruefung' && (!objekt || m.objekt_id === objekt.id))
  const stufen = MANGEL_STUFEN.slice(0, -1)
  const stufe = stufen.find(([id]) => id === suche.get('status')) || null
  const gefiltert = stufe ? offen.filter((m) => m.status === stufe[0]) : offen
  const zeilen = objekt ? [{ name: objekt.name, slug: objekt.slug, pfad: objekt.pfad, ids: [objekt.id] }] : gruppen(kontext)
  const bereich = nachBereich(kontext)
  const titel = objekt ? `Mängel in ${objekt.name}` : bereich ? 'Mängel nach Bereich' : kontext.bereichWahl ? `Mängel in ${kontext.bereichWahl.name}` : 'Mängel nach Objekt'
  return (
    <div className="seite cockpit">
      <Kopf titel={titel}>
        {mehrzahl(offen.length, 'Mangel ist', 'Mängel sind')} offen, davon {offen.filter(istErheblich).length} erheblich. Die Bearbeitung obliegt der Objektleitung.{' '}
        {kontext.leitung === 'bereich' ? 'Angebote über der Freigabegrenze geben Sie frei.' : 'Angebote über der Freigabegrenze gibt die Bereichsleitung frei.'}
      </Kopf>
      <section className="karte">
        <div className="filter"><Objektfilter kontext={kontext} objekt={objekt} /></div>
        {stufe && (
          <p className="leise" role="status">
            Gefiltert auf Status „{stufe[1]}“: {mehrzahl(gefiltert.length, 'Mangel', 'Mängel')}.{' '}
            <button type="button" className="textknopf" onClick={() => setze('status', null)}>Filter aufheben</button>
          </p>
        )}
        <div className="tabelle-wrapper">
          <table>
            <thead>
              <tr>
                <th>{bereich ? 'Bereich' : 'Objekt'}</th>
                <th className="zahlspalte">Offen</th>
                <th className="zahlspalte">Erheblich</th>
                {bereich && <th className="zahlspalte">Ältester erheblicher Mangel</th>}
                <th className="zahlspalte">Frist überschritten</th>
                <th className="zahlspalte">Wartet auf Freigabe</th>
                <th className="zahlspalte">Summe der Angebote</th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map((z) => <Zeile key={z.name} zeile={z} maengel={gefiltert.filter((m) => z.ids.includes(m.objekt_id))} kontext={kontext} />)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="karte">
        <h2>Mängel nach Status</h2>
        <p className="leise">Anzahl der offenen Mängel je Bearbeitungsstufe. Die Auswahl einer Stufe filtert die Tabelle oben.</p>
        <div className="stufenbalken">
          {stufen.map(([id, name]) => {
            const n = offen.filter((m) => m.status === id).length
            const aktiv = stufe?.[0] === id
            return (
              <button
                key={id}
                type="button"
                className={`stufenbalken__knopf ${aktiv ? 'stufenbalken__knopf--aktiv' : ''}`}
                aria-pressed={aktiv}
                title={aktiv ? 'Filter aufheben' : `Tabelle auf Status „${name}“ filtern`}
                onClick={() => setze('status', aktiv ? null : id)}
              >
                <span>{name}</span>
                <span className="objektbalken__spur objektbalken__spur--blau"><span style={{ width: `${(n / Math.max(1, offen.length)) * 100}%` }} /></span>
                <span className="zahlspalte">{n}</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

// Eine Zeile: ein Objekt (Name öffnet das Objektblatt) oder ein Bereich (Name filtert auf ihn)
function Zeile({ zeile, maengel, kontext }) {
  const erheblich = maengel.filter(istErheblich).length
  const freigabe = maengel.filter((m) => m.wartet_auf_leitung).length
  const zuSpaet = maengel.filter(istUeberfaellig).length
  const aelteste = maengel.filter((m) => istErheblich(m) && !['behoben', 'freimeldung', 'nachpruefung'].includes(m.status) && m.erstellt_am)
    .map((m) => Math.max(0, Math.floor((Date.now() - new Date(m.erstellt_am.replace(' ', 'T')).getTime()) / 86400000)))
  const aeltesterTage = aelteste.length ? Math.max(...aelteste) : null
  const summe = maengel.reduce((s, m) => s + (m.angebot_eur || 0), 0)
  // Zahlen führen zur Liste dieser Mängel; „Wartet auf Freigabe“ ist nur beim Bereich verlinkt
  const filter = zeile.bereich ? { bereich: zeile.bereich } : { bereich: kontext.bereichWahl?.slug, objekt: zeile.slug }
  const liste = (unterseite, zahl, klasse) =>
    zahl && (unterseite !== 'freigabe' || kontext.leitung === 'bereich') ? <Link className={klasse} to={baueAdresse(kontext.basis, 'maengel', unterseite, null, filter)}>{zahl}</Link> : zahl
  return (
    <tr>
      <td>{zeile.pfad ? <Link to={baueAdresse(zeile.pfad, 'uebersicht')}>{zeile.name}</Link> : <Zeilenname zeile={zeile} />}</td>
      <td className="zahlspalte">{maengel.length}</td>
      <td className="zahlspalte">{liste('erheblich', erheblich)}</td>
      {zeile.bereich && <td className="zahlspalte">{aeltesterTage === null ? '–' : mehrzahl(aeltesterTage, 'Tag', 'Tage')}</td>}
      <td className={`zahlspalte ${zuSpaet ? 'text-rot' : ''}`}>{zuSpaet}</td>
      <td className={`zahlspalte ${freigabe && kontext.leitung !== 'bereich' ? 'text-gelb' : ''}`}>{liste('freigabe', freigabe, 'text-gelb')}</td>
      <td className="zahlspalte">{summe ? ohneCent(summe) : '–'}</td>
    </tr>
  )
}
