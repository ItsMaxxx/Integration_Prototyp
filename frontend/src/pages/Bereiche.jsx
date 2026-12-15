import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse } from '../lib/adresse'
import { standRegel } from '../begriffe'
import { Bereichsfilter, Kopf, mehrzahl, quoteFarbe, quoteText, trend } from '../components/Leitung'
import { Objekttabelle } from './Cockpit'
import './Cockpit.css'

// Reiter „Bereiche“ der Niederlassung: die Bereiche nebeneinander und alle Objekte in einer Tabelle.
// Lädt immer die ganze Niederlassung; der gewählte Bereich ist hervorgehoben bzw. filtert die Objekte.
export default function Bereiche({ kontext }) {
  const [daten, setDaten] = useState(null)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    api(`/api/cockpit?einheitId=${kontext.einheit.id}`).then((d) => (d.success ? setDaten(d) : setFehler(d.message)))
  }, [kontext.einheit.id])

  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!daten) return <div className="laden">Lade Bereiche …</div>
  return kontext.unterseite === 'objekte' ? <AlleObjekte kontext={kontext} daten={daten} /> : <Vergleich kontext={kontext} daten={daten} />
}

function Vergleich({ kontext, daten }) {
  const { bereiche, objekte, ziele, kennzahlen: k } = daten
  const summe = (b, feld) => objekte.filter((o) => o.einheitId === b.id).reduce((s, o) => s + o[feld], 0)
  const zeilen = [
    ...bereiche.map((b) => ({ ...b, sicherheitsmaengel: summe(b, 'sicherheitsmaengel') })),
    { ...k, id: 'gesamt', name: 'Niederlassung gesamt', gesamt: true },
  ]
  const schwaechster = [...bereiche].filter((b) => b.quote !== null).sort((a, b) => a.quote - b.quote)[0]

  return (
    <div className="seite cockpit">
      <Kopf titel="Bereiche im Vergleich">
        {mehrzahl(bereiche.length, 'Bereich', 'Bereiche')} mit {mehrzahl(k.stand.gesamt, 'Objekt', 'Objekten')}.
        {schwaechster && ` Die niedrigste Nachweisquote weist ${schwaechster.name} mit ${schwaechster.quote} % auf.`} Die Objekte eines Bereichs sind über den Bereichsnamen abrufbar.
      </Kopf>
      <section className="karte">
        <div className="tabelle-wrapper">
          <table className="objekttabelle">
            <thead>
              <tr>
                <th>Bereich</th>
                {['Objekte', 'eingreifen / beobachten', 'Nachweis­quote', 'zum Vormonat', 'SV überfällig', 'Wartung überfällig', 'Vergabe 6 Monate', 'Sicherheits­mängel'].map((t) => (
                  <th key={t} className="zahlspalte">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {zeilen.map((b) => (
                <tr key={b.id} className={b.gesamt ? 'zeile--summe' : kontext.bereichWahl?.id === b.id ? 'zeile--gewaehlt' : undefined}>
                  <td>
                    {b.gesamt ? <strong>{b.name}</strong> : (
                      <Link to={baueAdresse(kontext.basis, 'bereiche', 'objekte', null, { bereich: b.slug })}><strong>{b.name}</strong></Link>
                    )}
                  </td>
                  <td className="zahlspalte">{b.stand.gesamt}</td>
                  <td className="zahlspalte">{b.stand.eingreifen} / {b.stand.beobachten}</td>
                  <td className={`zahlspalte text-${quoteFarbe(b.quote, ziele) || 'leise'}`}>{quoteText(b.quote)}</td>
                  <td className="zahlspalte">{trend(b.zumVormonat)}</td>
                  <td className={`zahlspalte ${b.svUeberfaellig ? 'text-rot' : ''}`}>{b.svUeberfaellig}</td>
                  <td className="zahlspalte">{b.wartungUeberfaellig}</td>
                  <td className="zahlspalte">{b.vergabe.gesichert} von {b.vergabe.gesamt}</td>
                  <td className="zahlspalte">{b.sicherheitsmaengel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="leise">
          Ziel {ziele.zielQuote} %. {standRegel(ziele.eingreifenUnter)} Sicherheitsmängel sind erhebliche Mängel, die noch nicht behoben wurden.
        </p>
      </section>
    </div>
  )
}

function AlleObjekte({ kontext, daten }) {
  const objekte = kontext.bereichWahl ? daten.objekte.filter((o) => o.einheitId === kontext.bereichWahl.id) : daten.objekte
  return (
    <div className="seite cockpit">
      <Kopf titel={kontext.bereichWahl ? `Objekte in ${kontext.bereichWahl.name}` : 'Alle Objekte der Niederlassung'}>
        {standRegel(daten.ziele.eingreifenUnter)} Die Kennzahlen eines Objekts sind über den Objektnamen abrufbar.
      </Kopf>
      <Objekttabelle objekte={objekte} ziele={daten.ziele} bereiche={daten.bereiche} filter={<Bereichsfilter kontext={kontext} />} />
    </div>
  )
}
