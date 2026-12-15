import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { BEGRIFFE, STAND, standRegel } from '../begriffe'
import { ALTER, Balkenliste, BILANZ, Bullet, Monatssaeulen, Sparkline } from '../components/Diagramme'
import Kennzahl from '../components/Kennzahl'
import { Bereichsfilter, Kopf, mehrzahl, nachBereich, ohneCent, quoteFarbe, quoteText, trend, useFilter } from '../components/Leitung'
import Quotenverlauf from '../components/Quotenverlauf'
import { Segmente } from './Uebersicht'
import './Cockpit.css'

// Übersicht für Niederlassungs- und Bereichsleitung: Summen, Verläufe und Ausreißer statt einzelner Termine.
//   Niederlassung: „Wo haben wir ein Haftungsrisiko, und wird es besser?“
//   Bereich:       „Welches Objekt braucht mich, und wer liefert nicht?“
// Filtert die Niederlassung auf einen Bereich, sieht sie dessen Zahlen je Objekt, aber ohne seine Entscheidungen.
export default function Cockpit({ kontext }) {
  const [suche] = useFilter()
  const [daten, setDaten] = useState(null)
  const [fehler, setFehler] = useState('')
  const gewerk = suche.get('gewerk') || 'alle'
  const leistung = suche.get('leistung') || 'alle'
  useEffect(() => {
    const pfad = `/api/cockpit?gewerk=${encodeURIComponent(gewerk)}&leistung=${leistung}`
    api(mitSicht(pfad, kontext)).then((d) => (d.success ? setDaten(d) : setFehler(d.message)))
  }, [kontext.sicht, gewerk, leistung])

  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!daten) return <div className="laden">Lade Übersicht …</div>
  const Seite = kontext.unterseite === 'gewerke' ? Gewerke : Kennzahlen
  return <Seite kontext={kontext} daten={daten} />
}

const vormonat = (n) =>
  n === null ? 'kein Vergleich zum Vormonat' : n === 0 ? 'unverändert zum Vormonat' : `${trend(n)} ${Math.abs(n) === 1 ? 'Punkt' : 'Punkte'} zum Vormonat`

function Kennzahlen({ kontext, daten }) {
  const { kennzahlen: k, ziele, einheit, bereiche, entscheidungenOffen } = daten
  const istNiederlassung = einheit.typ === 'niederlassung'
  // Die Niederlassung sieht einen Bereich, ohne dessen Entscheidungen zu treffen
  const bereichDerNiederlassung = !istNiederlassung && kontext.leitung === 'niederlassung'
  const adresse = (modul, unterseite, filter) => baueAdresse(kontext.basis, modul, unterseite, null, { bereich: kontext.bereichWahl?.slug, ...filter })
  const bereichsleitung = kontext.leitung === 'bereich'
  const svHinweis =
    k.svUeberfaellig === 0
      ? 'nichts überfällig'
      : `in ${mehrzahl(k.svObjekte, 'Objekt', 'Objekten')}${istNiederlassung ? ` und ${mehrzahl(k.svBereiche, 'Bereich', 'Bereichen')}` : ''}, ältester Fall ${mehrzahl(k.svAeltesterTage, 'Tag', 'Tage')}`

  return (
    <div className="seite cockpit">
      {istNiederlassung ? (
        <Kopf titel={`${einheit.name}: Nachweisquote ${quoteText(k.quote)}, Ziel ${ziele.zielQuote} %`}>
          {k.svUeberfaellig === 0 ? 'Keine SV-Prüfung ist überfällig.' : `${mehrzahl(k.svUeberfaellig, 'SV-Prüfung ist', 'SV-Prüfungen sind')} überfällig.`}
        </Kopf>
      ) : bereichDerNiederlassung ? (
        <Kopf titel={`${einheit.name}: Nachweisquote ${quoteText(k.quote)}, Ziel ${ziele.zielQuote} %`}>
          {mehrzahl(k.stand.eingreifen, 'Objekt braucht', 'Objekte brauchen')} Eingreifen.{' '}
          {mehrzahl(entscheidungenOffen.gesamt, 'Entscheidung liegt', 'Entscheidungen liegen')} bei der Bereichsleitung.
        </Kopf>
      ) : (
        <Kopf titel={einheit.name}>
          <Link to={baueAdresse(kontext.basis, 'objekte', null, null, { stand: 'eingreifen' })}>
            {mehrzahl(k.stand.eingreifen, 'Objekt erfordert', 'Objekte erfordern')}
          </Link>{' '}
          Ihr Eingreifen.{' '}
          <Link to={adresse('entscheidungen')}>{mehrzahl(entscheidungenOffen.gesamt, 'Entscheidung', 'Entscheidungen')}</Link>{' '}
          {entscheidungenOffen.gesamt === 1 ? 'liegt' : 'liegen'} zur Bearbeitung vor.
        </Kopf>
      )}

      <Seitenfilter kontext={kontext} gewerke={daten.gewerke} />
      <div className="raster raster--4">
        <Kennzahl
          titel={BEGRIFFE.nachweisquote.name}
          wert={k.quote ?? '–'}
          einheit={k.quote === null ? '' : '%'}
          farbe={quoteFarbe(k.quote, ziele)}
          grafik={<Bullet wert={k.quote} ziel={ziele.zielQuote} grenze={ziele.eingreifenUnter} />}
          hinweis={`Ziel ${ziele.zielQuote} %, Eingreifen unter ${ziele.eingreifenUnter} % · ${vormonat(k.zumVormonat)} · davon ${k.verspaetet} verspätet erfüllt`}
          info={BEGRIFFE.nachweisquote.erklaerung}
          to={bereichsleitung ? baueAdresse(kontext.basis, 'objekte', null, null, { sort: 'quote' }) : undefined}
        />
        <Kennzahl
          titel={istNiederlassung ? 'Haftungsrisiko: SV-Prüfungen überfällig' : 'SV-Prüfungen überfällig'}
          wert={k.svUeberfaellig}
          farbe={k.svUeberfaellig ? 'rot' : 'gruen'}
          hinweis={svHinweis}
          to={adresse('termine', 'ueberfaellig', { art: 'sv' })}
        />
        <Kennzahl
          titel={BEGRIFFE.vergabeGesichert.name}
          wert={k.vergabe.prozent ?? '–'}
          einheit={k.vergabe.prozent === null ? '' : '%'}
          hinweis={`${k.vergabe.gesichert} von ${k.vergabe.gesamt} Terminen der nächsten 6 Monate beauftragt`}
          info={BEGRIFFE.vergabeGesichert.erklaerung}
          to={adresse('termine', 'beauftragung-offen')}
        />
        {kontext.leitung === 'niederlassung' ? (
          <Kennzahl
            titel="Objekte im Plan"
            wert={`${k.stand.im_plan} von ${k.stand.gesamt}`}
            hinweis={`eingreifen: ${k.stand.eingreifen}, beobachten: ${k.stand.beobachten}`}
            info={standRegel(ziele.eingreifenUnter)}
            to={adresse('bereiche', istNiederlassung ? 'vergleich' : 'objekte')}
          />
        ) : (
          <Kennzahl
            titel="Ihre Entscheidungen"
            wert={entscheidungenOffen.gesamt}
            farbe={entscheidungenOffen.gesamt ? 'gelb' : undefined}
            hinweis={`davon ${mehrzahl(entscheidungenOffen.freigaben, 'Freigabe', 'Freigaben')} über ${ohneCent(ziele.freigabeGrenzeEur)}`}
            to={adresse('entscheidungen')}
          />
        )}
      </div>

      <Verlauf kontext={kontext} daten={daten} />
      {istNiederlassung && <Bereichskarten bereiche={bereiche} ziele={ziele} kontext={kontext} />}
    </div>
  )
}

// Filter für die ganze Übersicht: Gewerk und Leistung (Adresse: ?gewerk=<slug>&leistung=sv|wartung), bei der
// Niederlassung davor der Bereich
function Seitenfilter({ kontext, gewerke }) {
  const [suche, setze] = useFilter()
  const gewerk = suche.get('gewerk') || 'alle'
  const leistung = suche.get('leistung') || 'alle'
  return (
    <div className="filter" style={{ marginBottom: 0 }}>
      <Bereichsfilter kontext={kontext} />
      <label className="filter__wahl">
        Gewerk
        <select value={gewerk} onChange={(e) => setze('gewerk', e.target.value)}>
          <option value="alle">Alle Gewerke</option>
          {gewerke.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
        </select>
      </label>
      <Segmente titel="Leistung" wert={leistung} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={(w) => setze('leistung', w)} />
      <span className="leise">Die Auswahl gilt für alle Kennzahlen und Diagramme dieser Seite. Der Stand der Objekte bezieht sich stets auf alle Termine.</span>
    </div>
  )
}

const ZEITRAEUME = [['6', '6 Monate'], ['12', '12 Monate'], ['24', '24 Monate']]

// Verlauf und Überfälliges je Objekt, mit den Filtern der Seite
function Verlauf({ kontext, daten }) {
  const [suche, setze] = useFilter()
  const [verlauf, setVerlauf] = useState(null)
  const zeitraum = ['6', '12', '24'].includes(suche.get('zeitraum')) ? suche.get('zeitraum') : '12'
  const gewerk = suche.get('gewerk') || 'alle'
  const leistung = suche.get('leistung') || 'alle'
  useEffect(() => {
    let aktuell = true
    const pfad = `/api/kennzahlen/verlauf?monate=${zeitraum}&gewerk=${encodeURIComponent(gewerk)}&leistung=${leistung}`
    api(mitSicht(pfad, kontext)).then((d) => aktuell && d.success && setVerlauf(d))
    return () => { aktuell = false }
  }, [kontext.sicht, zeitraum, gewerk, leistung])

  const istNiederlassung = daten.einheit.typ === 'niederlassung'
  const jeObjekt = verlauf?.ueberfaelligJeObjekt || []
  // Ziele in den Terminlisten: dort heißt das Gewerk mit Namen, die Leistung „art“
  const gewerkName = daten.gewerke.find((g) => g.slug === gewerk)?.name
  const terminFilter = { bereich: kontext.bereichWahl?.slug, gewerk: gewerkName, art: leistung === 'alle' ? undefined : leistung }
  const zurListe = (filter) => baueAdresse(kontext.basis, 'termine', 'ueberfaellig', null, { ...terminFilter, ...filter })
  return (
    <>
      {!verlauf ? (
        <div className="laden">Lade Diagramme …</div>
      ) : istNiederlassung ? (
        <section className="karte">
          <div className="karte__kopfzeile">
            <h2>Nachweisquote je Bereich, letzte {zeitraum} Monate</h2>
            <Segmente titel="Zeitraum" wert={zeitraum} optionen={ZEITRAEUME} onWahl={(w) => setze('zeitraum', w, '12')} />
          </div>
          <p className="leise">Anteil der fälligen Termine mit Nachweis, jeweils zum Monatsende; der letzte Wert entspricht dem heutigen Stand.</p>
          <Quotenverlauf reihen={verlauf.reihen} gesamt={verlauf.gesamt} ziel={daten.ziele.zielQuote} />
        </section>
      ) : (
        <div className="raster raster--2">
          <section className="karte">
            <div className="karte__kopfzeile">
              <h2>Nachweise nach Fälligkeitsmonat</h2>
              <Segmente titel="Zeitraum" wert={zeitraum} optionen={ZEITRAEUME} onWahl={(w) => setze('zeitraum', w, '12')} />
            </div>
            <p className="leise">{bilanzSatz(verlauf.bilanz)} Eine Säule mit fehlenden Nachweisen öffnet die überfälligen Termine dieses Monats.</p>
            <Monatssaeulen
              monate={verlauf.bilanz}
              segmente={BILANZ}
              ziel={daten.ziele.zielQuote}
              to={(m) => (m.fehlt > 0 ? zurListe({ monat: m.monat }) : null)}
            />
          </section>
          <section className="karte">
            <h2>Überfällige Termine je Objekt nach Dauer</h2>
            <p className="leise">
              Stand heute, insgesamt {jeObjekt.reduce((s, o) => s + o.anzahl, 0)}. Der Objektname öffnet das Objektblatt, der Balken die Liste der überfälligen
              Termine.
            </p>
            <Balkenliste
              segmente={ALTER}
              einheit="überfällig"
              leer="Keine überfälligen Termine."
              zeilen={jeObjekt.map((o) => ({
                id: o.id,
                name: o.name,
                nameTo: baueAdresse(o.pfad, 'uebersicht'),
                unter: o.objektleitung ? `Objektleitung ${o.objektleitung}` : 'ohne Objektleitung',
                werte: o.alter,
                balkenTo: zurListe({ objekt: o.slug }),
                zusatz: o.sv ? `· ${o.sv} SV` : null,
                hinweis: o.sv ? `davon ${mehrzahl(o.sv, 'SV-Prüfung', 'SV-Prüfungen')}` : null,
              }))}
            />
            <p style={{ marginBottom: 0 }}>
              <Link to={kontext.leitung === 'niederlassung' ? baueAdresse(kontext.basis, 'bereiche', 'objekte', null, { bereich: kontext.bereichWahl?.slug }) : baueAdresse(kontext.basis, 'objekte')}>
                Alle Objekte vergleichen
              </Link>
            </p>
          </section>
        </div>
      )}
    </>
  )
}

// Kernaussage der Monatsbilanz in einem Satz
function bilanzSatz(bilanz) {
  const s = bilanz.reduce((a, m) => ({ f: a.f + m.fristgerecht, v: a.v + m.verspaetet, x: a.x + m.fehlt }), { f: 0, v: 0, x: 0 })
  const gesamt = s.f + s.v + s.x
  if (gesamt === 0) return 'Im Zeitraum war nichts fällig.'
  return `Von ${gesamt} fälligen Terminen wurden ${Math.round((s.f / gesamt) * 100)} % fristgerecht nachgewiesen, ${s.v} verspätet; ${s.x} sind überfällig.`
}

// Eine Karte je Bereich, die schwächste Quote zuerst; „Bereich ansehen“ filtert die Übersicht auf ihn
export function Bereichskarten({ bereiche, ziele, kontext }) {
  const reihenfolge = [...bereiche].sort((a, b) => (a.quote ?? 101) - (b.quote ?? 101) || a.name.localeCompare(b.name))
  return (
    <section>
      <h2>Bereiche</h2>
      <p className="leise">Die schwächste Nachweisquote zuerst.</p>
      <div className="raster raster--3">
        {reihenfolge.map((b) => (
          <div key={b.id} className="karte bereichskarte">
            <div className="bereichskarte__kopf">
              <div><strong>{b.name}</strong><div className="leise">{mehrzahl(b.stand.gesamt, 'Objekt', 'Objekte')}</div></div>
              <span className={`bereichskarte__quote text-${quoteFarbe(b.quote, ziele) || 'leise'}`}>{quoteText(b.quote)}</span>
            </div>
            <dl>
              <dt>Zum Vormonat</dt><dd>{trend(b.zumVormonat)}</dd>
              <dt>SV-Prüfungen überfällig</dt><dd className={b.svUeberfaellig ? 'text-rot' : ''}>{b.svUeberfaellig}</dd>
              <dt>Objekte eingreifen / beobachten</dt><dd>{b.stand.eingreifen} / {b.stand.beobachten}</dd>
              <dt>Vergabe 6 Monate</dt><dd>{b.vergabe.gesichert} von {b.vergabe.gesamt}</dd>
            </dl>
            <Link className="btn btn--klein" to={baueAdresse(kontext.basis, 'uebersicht', null, null, { bereich: b.slug })}>Bereich ansehen</Link>
          </div>
        ))}
      </div>
    </section>
  )
}

const DRINGLICHKEIT = { eingreifen: 0, beobachten: 1, im_plan: 2 }
const nachQuote = (a, b) => (a.quote ?? 101) - (b.quote ?? 101)
const absteigend = (feld) => (a, b) => feld(b) - feld(a)

// Sortierungen der Objekttabelle, jeweils das Auffälligste zuerst (Adresse: ?sort=…)
const SORTIERUNG = {
  handlungsbedarf: (a, b) => DRINGLICHKEIT[a.stand] - DRINGLICHKEIT[b.stand] || nachQuote(a, b),
  name: (a, b) => a.name.localeCompare(b.name, 'de'),
  quote: nachQuote,
  trend: (a, b) => (a.dreiMonate ?? 999) - (b.dreiMonate ?? 999),
  sv: absteigend((o) => o.svUeberfaellig),
  wartung: absteigend((o) => o.wartungUeberfaellig),
  vergabe: (a, b) => (a.vergabe.prozent ?? 101) - (b.vergabe.prozent ?? 101),
  prueffaelle: absteigend((o) => o.prueffaelle),
  maengel: absteigend((o) => o.sicherheitsmaengel),
}

// Spaltenkopf, der die Tabelle nach dieser Spalte sortiert; ein zweiter Klick stellt die Standardsortierung her
function Sortierkopf({ id, aktiv, setze, zahl = true, children }) {
  return (
    <th className={zahl ? 'zahlspalte' : undefined} aria-sort={aktiv === id ? 'descending' : 'none'}>
      <button type="button" className={`sortierkopf ${aktiv === id ? 'sortierkopf--aktiv' : ''}`} onClick={() => setze('sort', aktiv === id ? 'handlungsbedarf' : id, 'handlungsbedarf')}>
        {children}
      </button>
    </th>
  )
}

export function Objekttabelle({ objekte, ziele, bereiche, filter }) {
  const [suche, setze] = useFilter()
  const stand = STAND[suche.get('stand')] ? suche.get('stand') : 'alle'
  const sortierung = SORTIERUNG[suche.get('sort')] ? suche.get('sort') : 'handlungsbedarf'
  const anzahl = (s) => objekte.filter((o) => s === 'alle' || o.stand === s).length
  const liste = objekte
    .filter((o) => stand === 'alle' || o.stand === stand)
    .sort((a, b) => SORTIERUNG[sortierung](a, b) || a.name.localeCompare(b.name, 'de'))
  const bereichName = bereiche && Object.fromEntries(bereiche.map((b) => [b.id, b.name]))
  const standOptionen = [['alle', 'Alle'], ['eingreifen', 'Eingreifen'], ['beobachten', 'Beobachten'], ['im_plan', 'Im Plan']]

  return (
    <section className="karte">
      <div className="filter">
        <Segmente titel="Stand" wert={stand} optionen={standOptionen.map(([id, text]) => [id, `${text} (${anzahl(id)})`])} onWahl={(w) => setze('stand', w)} />
        {filter}
        <span className="leise">
          {sortierung === 'handlungsbedarf' ? 'Sortiert nach Handlungsbedarf.' : 'Ein Klick auf den Spaltenkopf sortiert; ein zweiter Klick stellt die Sortierung nach Handlungsbedarf wieder her.'}
        </span>
      </div>
      {liste.length === 0 ? (
        <div className="leer">Kein Objekt in dieser Auswahl.</div>
      ) : (
        <div className="tabelle-wrapper">
          <table className="objekttabelle">
            <thead>
              <tr>
                <Sortierkopf id="name" aktiv={sortierung} setze={setze} zahl={false}>Objekt</Sortierkopf>
                <Sortierkopf id="handlungsbedarf" aktiv={sortierung} setze={setze} zahl={false}>Stand</Sortierkopf>
                <Sortierkopf id="quote" aktiv={sortierung} setze={setze}>Nachweis{'\u00ad'}quote</Sortierkopf>
                <Sortierkopf id="trend" aktiv={sortierung} setze={setze}>Verlauf 12 Monate</Sortierkopf>
                <Sortierkopf id="sv" aktiv={sortierung} setze={setze}>SV überfällig</Sortierkopf>
                <Sortierkopf id="wartung" aktiv={sortierung} setze={setze}>Wartung überfällig</Sortierkopf>
                <Sortierkopf id="vergabe" aktiv={sortierung} setze={setze}>Vergabe 6 Monate</Sortierkopf>
                <Sortierkopf id="prueffaelle" aktiv={sortierung} setze={setze}>Prüffälle</Sortierkopf>
                <Sortierkopf id="maengel" aktiv={sortierung} setze={setze}>Sicherheits{'\u00ad'}mängel</Sortierkopf>
              </tr>
            </thead>
            <tbody>
              {liste.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link to={baueAdresse(o.pfad, 'uebersicht')}><strong>{o.name}</strong></Link>
                    <div className="leise">
                      {[bereichName?.[o.einheitId], o.objektleitung ? `Objektleitung ${o.objektleitung}` : 'ohne Objektleitung'].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td><span className={`chip ${STAND[o.stand][0]}`}>{STAND[o.stand][1]}</span></td>
                  <td className={`zahlspalte text-${quoteFarbe(o.quote, ziele) || 'leise'}`}>{quoteText(o.quote)}</td>
                  <td className="zahlspalte">
                    <Sparkline werte={o.verlauf || []} label={`Nachweisquote ${o.name}, letzte 12 Monatsenden: ${(o.verlauf || []).map((v) => (v === null ? '–' : `${v} %`)).join(', ')}`} />
                    <span className="leise" title="Veränderung in Prozentpunkten gegenüber vor drei Monaten"> {trend(o.dreiMonate)}</span>
                  </td>
                  <td className={`zahlspalte ${o.svUeberfaellig ? 'text-rot' : ''}`}>{o.svUeberfaellig}</td>
                  <td className="zahlspalte">{o.wartungUeberfaellig}</td>
                  <td className="zahlspalte">{o.vergabe.gesichert} von {o.vergabe.gesamt}</td>
                  <td className="zahlspalte">{o.prueffaelle}</td>
                  <td className="zahlspalte">{o.sicherheitsmaengel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// Matrix Gewerk × Bereich (Niederlassung) bzw. Gewerk × Objekt (Bereich): überfällige oder nicht beauftragte Termine
function Gewerke({ kontext }) {
  const [suche, setze] = useFilter()
  const [matrix, setMatrix] = useState(null)
  const metrik = suche.get('matrix') === 'nicht-beauftragt' ? 'nicht-beauftragt' : 'ueberfaellig'
  useEffect(() => {
    api(mitSicht(`/api/kennzahlen/gewerke?metrik=${metrik.replace('-', '_')}`, kontext)).then((d) => d.success && setMatrix({ ...d, fuer: metrik }))
  }, [kontext.sicht, metrik])
  if (matrix?.fuer !== metrik) return <div className="laden">Lade Matrix …</div>

  const max = Math.max(1, ...matrix.zeilen.flatMap((z) => Object.values(z.werte)))
  const gesamt = matrix.zeilen.reduce((s, z) => s + z.summe, 0)
  const spitze = matrix.zeilen[0]
  const wort = metrik === 'ueberfaellig' ? 'überfällig' : 'in den nächsten 6 Monaten fällig und noch nicht beauftragt'
  const liste = metrik === 'ueberfaellig' ? 'ueberfaellig' : 'beauftragung-offen'
  return (
    <div className="seite cockpit">
      <Kopf titel={`${metrik === 'ueberfaellig' ? 'Überfällige' : 'Nicht beauftragte'} Termine nach Gewerk und ${nachBereich(kontext) ? 'Bereich' : 'Objekt'}${kontext.bereichWahl ? ` in ${kontext.bereichWahl.name}` : ''}`}>
        Anzahl der Termine je Gewerk; die Farbintensität entspricht der Anzahl. Zahl und Gewerk öffnen die zugehörige Terminliste.
      </Kopf>
      <section className="karte">
        <div className="filter">
          <Segmente titel="Kennzahl" wert={metrik} optionen={[['ueberfaellig', 'Überfällig'], ['nicht-beauftragt', 'Nicht beauftragt']]} onWahl={(w) => setze('matrix', w, 'ueberfaellig')} />
          <Bereichsfilter kontext={kontext} />
        </div>
        <p>{gesamt === 0 ? `Nichts ist ${wort}.` : `${spitze.gewerk}: ${spitze.summe} von ${gesamt} Terminen ${wort}.`}</p>
        <div className="tabelle-wrapper">
          <table className={`matrix matrix--${metrik}`}>
            <thead>
              {/* Spalten der Niederlassung ohne „Bereich“ davor: Bei zehn Bereichen passt die Matrix sonst nicht in die Breite */}
              <tr><th>Gewerk</th>{matrix.spalten.map((s) => <th key={s.id} className="zahlspalte">{s.bereich ? s.name.replace(/^Bereich /, '') : s.name}</th>)}<th className="zahlspalte">Summe</th></tr>
            </thead>
            <tbody>
              {matrix.zeilen.map((z) => (
                <tr key={z.gewerk}>
                  <td><Link to={baueAdresse(kontext.basis, 'termine', liste, null, { bereich: kontext.bereichWahl?.slug, gewerk: z.gewerk })}>{z.gewerk}</Link></td>
                  {matrix.spalten.map((s) => <td key={s.id}><Zelle wert={z.werte[s.id] || 0} max={max} titel={`${z.gewerk}, ${s.name}`} wort={wort} to={baueAdresse(kontext.basis, 'termine', liste, null, s.bereich ? { bereich: s.bereich, gewerk: z.gewerk } : { bereich: kontext.bereichWahl?.slug, objekt: s.slug, gewerk: z.gewerk })} /></td>)}
                  <td className="zahlspalte"><strong>{z.summe}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function Zelle({ wert, max, titel, wort, to }) {
  if (wert === 0) return <span className="matrix__zelle matrix__zelle--leer">0</span>
  const staerke = 0.15 + (0.65 * wert) / max
  return (
    <Link className={`matrix__zelle ${staerke > 0.45 ? 'matrix__zelle--kraeftig' : ''}`} style={{ '--staerke': staerke }} to={to} title={`${titel}: ${wert} ${wort}`}>
      {wert}
    </Link>
  )
}
