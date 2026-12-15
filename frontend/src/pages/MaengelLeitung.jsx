import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { MANGEL_STUFEN } from '../begriffe'
import { Kopf, Objektfilter, Zeilenname, gewaehltesObjekt, gruppen, mehrzahl, nachBereich, ohneCent, useFilter } from '../components/Leitung'
import Maengel, { istErheblich, istUeberfaellig } from './Maengel'
import './Cockpit.css'

// Mängel für die Leitung: Summen je Objekt, in der Niederlassung je Bereich. Einzeln nur, was sie angeht: Angebote zur
// Freigabe (Bereich) und erhebliche Mängel.
export default function MaengelLeitung({ kontext }) {
  return kontext.unterseite.startsWith('nach-') ? <NachObjekt kontext={kontext} /> : <Maengel kontext={kontext} />
}

function NachObjekt({ kontext }) {
  const [suche] = useFilter()
  const [alle, setAlle] = useState(null)
  useEffect(() => {
    api(mitSicht('/api/maengel', kontext)).then((d) => setAlle(d.maengel || []))
  }, [kontext.sicht])
  if (!alle) return <div className="laden">Lade Mängel …</div>

  const objekt = gewaehltesObjekt(kontext, suche)
  const offen = alle.filter((m) => m.status !== 'nachpruefung' && (!objekt || m.objekt_id === objekt.id))
  const zeilen = objekt ? [{ name: objekt.name, slug: objekt.slug, pfad: objekt.pfad, ids: [objekt.id] }] : gruppen(kontext)
  const bereich = nachBereich(kontext)
  const titel = objekt ? `Mängel in ${objekt.name}` : bereich ? 'Mängel nach Bereich' : kontext.bereichWahl ? `Mängel in ${kontext.bereichWahl.name}` : 'Mängel nach Objekt'
  return (
    <div className="seite cockpit">
      <Kopf titel={titel}>
        {mehrzahl(offen.length, 'Mangel ist', 'Mängel sind')} offen, davon {offen.filter(istErheblich).length} erheblich. Bearbeiten kann sie die Objektleitung,{' '}
        {kontext.leitung === 'bereich' ? 'Sie geben Angebote frei.' : 'Angebote über der Freigabegrenze gibt die Bereichsleitung frei.'}
      </Kopf>
      <section className="karte">
        <div className="filter"><Objektfilter kontext={kontext} objekt={objekt} /></div>
        <div className="tabelle-wrapper">
          <table>
            <thead>
              <tr>
                <th>{bereich ? 'Bereich' : 'Objekt'}</th>
                <th className="zahlspalte">Offen</th>
                <th className="zahlspalte">Erheblich</th>
                <th className="zahlspalte">Frist überschritten</th>
                <th className="zahlspalte">Wartet auf Freigabe</th>
                <th className="zahlspalte">Summe der Angebote</th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map((z) => <Zeile key={z.name} zeile={z} maengel={offen.filter((m) => z.ids.includes(m.objekt_id))} kontext={kontext} />)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="karte">
        <h2>Wo die offenen Mängel stehen</h2>
        <div className="objektbalken">
          {MANGEL_STUFEN.slice(0, -1).map(([id, name]) => {
            const n = offen.filter((m) => m.status === id).length
            return (
              <div key={id} className="objektbalken__zeile">
                <span>{name}</span>
                <span className="objektbalken__spur objektbalken__spur--blau"><span style={{ width: `${(n / Math.max(1, offen.length)) * 100}%` }} /></span>
                <span className="zahlspalte">{n}</span>
              </div>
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
  const summe = maengel.reduce((s, m) => s + (m.angebot_eur || 0), 0)
  // Zahlen führen zur Liste dieser Mängel; „Warten auf Freigabe“ gibt es nur beim Bereich
  const filter = zeile.bereich ? { bereich: zeile.bereich } : { bereich: kontext.bereichWahl?.slug, objekt: zeile.slug }
  const liste = (unterseite, zahl, klasse) =>
    zahl && (unterseite !== 'freigabe' || kontext.leitung === 'bereich') ? <Link className={klasse} to={baueAdresse(kontext.basis, 'maengel', unterseite, null, filter)}>{zahl}</Link> : zahl
  return (
    <tr>
      <td>{zeile.pfad ? <Link to={baueAdresse(zeile.pfad, 'uebersicht')}>{zeile.name}</Link> : <Zeilenname zeile={zeile} />}</td>
      <td className="zahlspalte">{maengel.length}</td>
      <td className="zahlspalte">{liste('erheblich', erheblich)}</td>
      <td className={`zahlspalte ${zuSpaet ? 'text-rot' : ''}`}>{zuSpaet}</td>
      <td className={`zahlspalte ${freigabe && kontext.leitung !== 'bereich' ? 'text-gelb' : ''}`}>{liste('freigabe', freigabe, 'text-gelb')}</td>
      <td className="zahlspalte">{summe ? ohneCent(summe) : '–'}</td>
    </tr>
  )
}
