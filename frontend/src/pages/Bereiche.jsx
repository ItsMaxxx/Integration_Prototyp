import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { standRegel, grundText, aufmerksamkeitRegel, ENTSCHEIDUNG_TAGE } from '../begriffe'
import { Bereichsfilter, Kopf, mehrzahl, ohneCent, quoteFarbe, quoteText, trend, useFilter } from '../components/Leitung'
import { Bullet, Sparkline } from '../components/Diagramme'
import { Objekttabelle } from './Cockpit'
import './Cockpit.css'
import './Bereiche.css'

// Reiter „Bereiche“ der Niederlassung: die Bereiche nebeneinander und alle Objekte in einer Tabelle.
// Lädt immer die ganze Niederlassung; der gewählte Bereich ist hervorgehoben bzw. filtert die Objekte.
export default function Bereiche({ kontext }) {
  if (kontext.unterseite === 'entscheidungen') return <EntscheidungenBereiche kontext={kontext} />
  return <Geladen kontext={kontext} />
}

function Geladen({ kontext }) {
  const [daten, setDaten] = useState(null)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    api(`/api/cockpit?einheitId=${kontext.einheit.id}`).then((d) => (d.success ? setDaten(d) : setFehler(d.message)))
  }, [kontext.einheit.id])

  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!daten) return <div className="laden">Lade Bereiche …</div>
  return kontext.unterseite === 'objekte' ? <AlleObjekte kontext={kontext} daten={daten} /> : <Vergleich kontext={kontext} daten={daten} />
}

const tage = (n) => mehrzahl(n, 'Tag', 'Tagen')
const SORT = {
  aufmerksamkeit: (a, b) => b.gruende.length - a.gruende.length || (a.quote ?? 101) - (b.quote ?? 101),
  name: (a, b) => a.name.localeCompare(b.name, 'de'),
  objekte: (a, b) => b.stand.gesamt - a.stand.gesamt,
  eingreifen: (a, b) => b.stand.eingreifen - a.stand.eingreifen || b.stand.beobachten - a.stand.beobachten,
  quote: (a, b) => (a.quote ?? 101) - (b.quote ?? 101),
  verlauf: (a, b) => (a.dreiMonate ?? 0) - (b.dreiMonate ?? 0),
  unter: (a, b) => b.unter.unterZiel - a.unter.unterZiel,
  sv: (a, b) => b.svUeberfaellig - a.svUeberfaellig,
  wartung: (a, b) => b.wartungUeberfaellig - a.wartungUeberfaellig,
  vergabe: (a, b) => (a.vergabe.prozent ?? 101) - (b.vergabe.prozent ?? 101),
  entscheidungen: (a, b) => b.entscheidungen.offen - a.entscheidungen.offen,
  maengel: (a, b) => b.sicherheitsmaengel - a.sicherheitsmaengel,
}

function Sortierkopf({ id, aktiv, setze, zahl = true, children }) {
  return (
    <th className={zahl ? 'zahlspalte' : undefined} aria-sort={aktiv === id ? 'descending' : 'none'}>
      <button type="button" className={`sortierkopf ${aktiv === id ? 'sortierkopf--aktiv' : ''}`} onClick={() => setze('sort', aktiv === id ? 'aufmerksamkeit' : id, 'aufmerksamkeit')}>
        {children}
      </button>
    </th>
  )
}

function Vergleich({ kontext, daten }) {
  const { bereiche, ziele, kennzahlen: k } = daten
  const [suche, setze] = useFilter()
  const sortierung = SORT[suche.get('sort')] ? suche.get('sort') : 'aufmerksamkeit'
  const liste = [...bereiche].sort((a, b) => SORT[sortierung](a, b) || a.name.localeCompare(b.name, 'de'))
  const auffaellig = bereiche.filter((b) => b.gruende.length > 0)
  const schwaechster = [...bereiche].filter((b) => b.quote !== null).sort((a, b) => a.quote - b.quote)[0]
  const gesamtSicher = bereiche.reduce((s, b) => s + b.sicherheitsmaengel, 0)
  const z = k.zustaendigkeit || { ohneBereichsleitung: 0, ohneObjektleitung: 0, ohnePlan: 0 }
  const ohnePlanGesamt = k.stand.ohne_plan || 0
  const alterSv = k.svAlter?.ueber90 || 0
  const bLink = (b, unterseite, filter) => baueAdresse(kontext.basis, 'bereiche', unterseite, null, { bereich: b.slug, ...filter })

  const satz = auffaellig.length === 0
    ? 'Kein Bereich braucht derzeit die Aufmerksamkeit der Niederlassung.'
    : `${auffaellig.length === 1 ? `${auffaellig[0].name} braucht` : `${mehrzahl(auffaellig.length, 'Bereich braucht', 'Bereiche brauchen')}`} die Aufmerksamkeit der Niederlassung${auffaellig.length === 1 ? `: ${auffaellig[0].gruende.map((g) => grundText(g, auffaellig[0])).join('; ')}` : ''}.`

  return (
    <div className="seite cockpit">
      <Kopf titel="Bereiche im Vergleich">
        {satz}{schwaechster && ` Die niedrigste Nachweisquote weist ${schwaechster.name} mit ${schwaechster.quote} % auf.`}
      </Kopf>
      <section className="karte">
        <div className="filter">
          <span className="leise">
            {sortierung === 'aufmerksamkeit' ? 'Sortiert nach Aufmerksamkeit, dann nach Nachweisquote.' : 'Ein zweiter Klick auf den Spaltenkopf stellt die Sortierung nach Aufmerksamkeit wieder her.'}
          </span>
        </div>
        <div className="tabelle-wrapper">
          <table className="objekttabelle">
            <thead>
              <tr>
                <Sortierkopf id="name" aktiv={sortierung} setze={setze} zahl={false}>Bereich</Sortierkopf>
                <Sortierkopf id="aufmerksamkeit" aktiv={sortierung} setze={setze} zahl={false}>Aufmerksamkeit</Sortierkopf>
                <Sortierkopf id="objekte" aktiv={sortierung} setze={setze}>Objekte</Sortierkopf>
                <Sortierkopf id="eingreifen" aktiv={sortierung} setze={setze}>eingreifen / beobachten</Sortierkopf>
                <Sortierkopf id="quote" aktiv={sortierung} setze={setze}>Nachweis{'\u00ad'}quote</Sortierkopf>
                <Sortierkopf id="verlauf" aktiv={sortierung} setze={setze}>Verlauf 12 Monate</Sortierkopf>
                <Sortierkopf id="unter" aktiv={sortierung} setze={setze}>Monate unter Ziel</Sortierkopf>
                <Sortierkopf id="sv" aktiv={sortierung} setze={setze}>SV überfällig</Sortierkopf>
                <Sortierkopf id="wartung" aktiv={sortierung} setze={setze}>Wartung überfällig</Sortierkopf>
                <Sortierkopf id="vergabe" aktiv={sortierung} setze={setze}>Vergabe 6 Monate</Sortierkopf>
                <Sortierkopf id="entscheidungen" aktiv={sortierung} setze={setze}>Entscheidungen</Sortierkopf>
                <Sortierkopf id="maengel" aktiv={sortierung} setze={setze}>Sicherheits{'\u00ad'}mängel</Sortierkopf>
              </tr>
            </thead>
            <tbody>
              {liste.map((b) => (
                <tr key={b.id}>
                  <td>
                    <Link to={bLink(b, 'objekte')}><strong>{b.name}</strong></Link>
                    <div className={b.bereichsleitung ? 'leise' : 'text-rot'}>{b.bereichsleitung ? `Bereichsleitung ${b.bereichsleitung}` : 'ohne Bereichsleitung'}</div>
                  </td>
                  <td>
                    {b.gruende.length === 0 ? '–' : (
                      <div className="gruende">{b.gruende.map((g) => <span key={g} className="chip chip--gelb">{grundText(g, b)}</span>)}</div>
                    )}
                  </td>
                  <td className="zahlspalte">{b.stand.gesamt}</td>
                  <td className="zahlspalte">
                    {b.stand.eingreifen} / {b.stand.beobachten}
                    {b.stand.ohne_plan > 0 && <div className="leise">{b.stand.ohne_plan} ohne Plan</div>}
                  </td>
                  <td className="zahlspalte">
                    <span className={`text-${quoteFarbe(b.quote, b.ziele) || 'leise'}`}>{quoteText(b.quote)}</span>
                    <Bullet wert={b.quote} ziel={b.ziele.zielQuote} grenze={b.ziele.eingreifenUnter} />
                  </td>
                  <td className="zahlspalte">
                    <Sparkline werte={b.verlauf || []} label={`Nachweisquote ${b.name}, letzte 12 Monatsenden: ${(b.verlauf || []).map((v) => (v === null ? '–' : `${v} %`)).join(', ')}`} />
                    <span className="leise" title="Veränderung in Prozentpunkten gegenüber vor drei Monaten"> {trend(b.dreiMonate)}</span>
                  </td>
                  <td className="zahlspalte">{b.unter.unterZiel} von {b.unter.monate}</td>
                  <td className={`zahlspalte ${b.svUeberfaellig ? 'text-rot' : ''}`}>
                    {b.svUeberfaellig}
                    {b.svAlter.ueber90 > 0 && <div className="leise">davon {b.svAlter.ueber90} über 90 Tage</div>}
                  </td>
                  <td className="zahlspalte">{b.wartungUeberfaellig}</td>
                  <td className="zahlspalte">{b.vergabe.gesichert} von {b.vergabe.gesamt}</td>
                  <td className="zahlspalte">
                    <Link to={bLink(b, 'entscheidungen')}>{b.entscheidungen.offen}</Link>
                    {b.entscheidungen.offen > 0 && <div className="leise">ältester Fall seit {tage(b.entscheidungen.aeltesterTage)}</div>}
                  </td>
                  <td className="zahlspalte">{b.sicherheitsmaengel}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="zeile--summe">
                <td><strong>Niederlassung gesamt</strong></td>
                <td>{k.bereicheAufmerksamkeit ? `${mehrzahl(k.bereicheAufmerksamkeit, 'Bereich', 'Bereiche')}` : '–'}</td>
                <td className="zahlspalte">{k.stand.gesamt}</td>
                <td className="zahlspalte">
                  {k.stand.eingreifen} / {k.stand.beobachten}
                  {ohnePlanGesamt > 0 && <div className="leise">{ohnePlanGesamt} ohne Plan</div>}
                </td>
                <td className={`zahlspalte text-${quoteFarbe(k.quote, ziele) || 'leise'}`}>{quoteText(k.quote)}</td>
                <td className="zahlspalte"><span className="leise">{trend(k.zumVormonat)} zum Vormonat</span></td>
                <td className="zahlspalte">–</td>
                <td className={`zahlspalte ${k.svUeberfaellig ? 'text-rot' : ''}`}>
                  {k.svUeberfaellig}
                  {alterSv > 0 && <div className="leise">davon {alterSv} über 90 Tage</div>}
                </td>
                <td className="zahlspalte">{k.wartungUeberfaellig}</td>
                <td className="zahlspalte">{k.vergabe.gesichert} von {k.vergabe.gesamt}</td>
                <td className="zahlspalte">{k.entscheidungen?.offen ?? 0}</td>
                <td className="zahlspalte">{gesamtSicher}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="leise">
          Ziel {ziele.zielQuote} %. {standRegel(ziele.eingreifenUnter)} {aufmerksamkeitRegel} Sicherheitsmängel sind erhebliche Mängel, die noch nicht behoben wurden.
        </p>
      </section>
      <Zustaendigkeit kontext={kontext} z={z} ohnePlan={ohnePlanGesamt} />
    </div>
  )
}

function Zustaendigkeit({ kontext, z, ohnePlan }) {
  const alles0 = !z.ohneBereichsleitung && !z.ohneObjektleitung && !ohnePlan
  const zeilen = [
    ['Bereiche ohne Bereichsleitung', z.ohneBereichsleitung, null],
    ['Objekte ohne Objektleitung', z.ohneObjektleitung, null],
    ['Objekte ohne Plan', ohnePlan, baueAdresse(kontext.basis, 'bereiche', 'objekte', null, { stand: 'ohne_plan' })],
  ]
  return (
    <section className="karte">
      <h2>Zuständigkeit</h2>
      <p>
        {alles0
          ? 'Jeder Bereich hat eine Bereichsleitung, jedes Objekt eine Objektleitung und einen Plan.'
          : 'Die Kontrolle delegierter Betreiberpflichten bleibt bei der Leitung. Jede Pflicht braucht eine zuständige Person; ohne Bereichsleitung, Objektleitung oder Plan bleibt sie unbeobachtet.'}
      </p>
      <ul className="zustaendigkeit">
        {zeilen.map(([text, n, to]) => (
          <li key={text} className={n > 0 ? 'text-rot' : undefined}>
            <strong>{n}</strong> {to && n > 0 ? <Link to={to}>{text}</Link> : text}
          </li>
        ))}
      </ul>
    </section>
  )
}

const ART = { sv: 'SV-Prüfung überfällig', freigabe: 'Freigabe', prueffall: 'Prüffall' }

function EntscheidungenBereiche({ kontext }) {
  const [daten, setDaten] = useState(null)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    setDaten(null)
    api(mitSicht('/api/entscheidungen', kontext)).then((d) => (d.success ? setDaten(d) : setFehler(d.message)))
  }, [kontext.sicht])
  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!daten) return <div className="laden">Lade Entscheidungen …</div>

  const { bereiche, entscheidungen } = daten
  const wahl = kontext.bereichWahl
  const s = bereiche.reduce((a, b) => ({
    sv: a.sv + b.sv, freigaben: a.freigaben + b.freigaben, summe: a.summe + b.freigabeSumme, prueffaelle: a.prueffaelle + b.prueffaelle,
    offen: a.offen + b.offen, lange: a.lange + b.lange, aelteste: Math.max(a.aelteste, b.aeltesterTage || 0),
  }), { sv: 0, freigaben: 0, summe: 0, prueffaelle: 0, offen: 0, lange: 0, aelteste: 0 })
  const spitze = [...bereiche].sort((a, b) => b.offen - a.offen)[0]
  const satz = s.offen === 0
    ? 'Es sind keine Entscheidungen offen.'
    : `${mehrzahl(s.offen, 'Entscheidung ist', 'Entscheidungen sind')} offen (${mehrzahl(s.sv, 'SV-Prüfung', 'SV-Prüfungen')}, ${mehrzahl(s.freigaben, 'Freigabe', 'Freigaben')} über zusammen ${ohneCent(s.summe)}, ${mehrzahl(s.prueffaelle, 'Prüffall', 'Prüffälle')}). Der älteste Fall ist seit ${tage(s.aelteste)} offen; ${s.lange === 0 ? `keiner ist länger als ${ENTSCHEIDUNG_TAGE} Tage offen` : `${s.lange} sind länger als ${ENTSCHEIDUNG_TAGE} Tage offen`}.${!wahl && spitze && spitze.offen > 0 ? ` Die meisten offenen Fälle hat ${spitze.name}.` : ''}`

  const zelle = (b) => (
    <>
      <td className="zahlspalte">{b.sv}</td>
      <td className="zahlspalte">{b.freigaben}{b.freigaben > 0 && <div className="leise">{ohneCent(b.freigabeSumme)}</div>}</td>
      <td className="zahlspalte">{b.prueffaelle}</td>
      <td className="zahlspalte">{b.offen > 0 ? mehrzahl(b.aeltesterTage, 'Tag', 'Tage') : '–'}</td>
      <td className={`zahlspalte ${b.lange ? 'text-rot' : ''}`}>{b.lange}</td>
    </>
  )
  const kopfzellen = (
    <>
      <th className="zahlspalte">SV überfällig</th><th className="zahlspalte">Freigaben</th><th className="zahlspalte">Prüffälle</th>
      <th className="zahlspalte">Ältester Fall</th><th className="zahlspalte">Länger als {ENTSCHEIDUNG_TAGE} Tage offen</th>
    </>
  )

  return (
    <div className="seite cockpit">
      <Kopf titel={wahl ? `Entscheidungen in ${wahl.name}` : 'Entscheidungen in den Bereichen'}>{satz}</Kopf>
      <section className="karte">
        <div className="filter"><Bereichsfilter kontext={kontext} /></div>
        <div className="tabelle-wrapper">
          <table className="objekttabelle">
            <thead><tr><th>Bereich</th>{kopfzellen}</tr></thead>
            <tbody>
              {bereiche.map((b) => (
                <tr key={b.id}>
                  <td>{wahl ? <strong>{b.name}</strong> : <Link to={baueAdresse(kontext.basis, 'bereiche', 'entscheidungen', null, { bereich: b.slug })}><strong>{b.name}</strong></Link>}</td>
                  {zelle(b)}
                </tr>
              ))}
            </tbody>
            {bereiche.length > 1 && (
              <tfoot>
                <tr className="zeile--summe">
                  <td><strong>Niederlassung gesamt</strong></td>
                  {zelle({ sv: s.sv, freigaben: s.freigaben, freigabeSumme: s.summe, prueffaelle: s.prueffaelle, offen: s.offen, aeltesterTage: s.aelteste, lange: s.lange })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <p className="leise">Freigeben und erinnern ist Sache der Bereichsleitung.</p>
      </section>
      {wahl && (
        <section className="karte">
          <h2>Offene Fälle in {wahl.name}</h2>
          {entscheidungen.length === 0 ? <div className="leer">✓ Keine offenen Fälle.</div> : (
            <div className="tabelle-wrapper">
              <table className="objekttabelle">
                <thead>
                  <tr><th>Art</th><th>Objekt</th><th>Anlage / Titel</th><th className="zahlspalte">Betrag</th><th className="zahlspalte">Offen seit</th><th>Erinnerung</th></tr>
                </thead>
                <tbody>
                  {entscheidungen.map((f) => {
                    const seit = f.art === 'freigabe' ? f.wartetTage : f.tage
                    return (
                      <tr key={f.schluessel}>
                        <td>{ART[f.art]}</td>
                        <td><Link to={baueAdresse(f.objektPfad, 'uebersicht')}>{f.objekt}</Link></td>
                        <td>{f.art === 'sv' ? f.anlage : f.titel || f.anlage || '–'}</td>
                        <td className="zahlspalte">{f.art === 'freigabe' ? ohneCent(f.betrag) : '–'}</td>
                        <td className={`zahlspalte ${seit > ENTSCHEIDUNG_TAGE ? 'text-rot' : ''}`}>{seit === undefined || seit === null ? '–' : tage(seit)}</td>
                        <td>{f.erinnertAm ? `Erinnert am ${datum(f.erinnertAm)}` : 'Nicht erinnert'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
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
