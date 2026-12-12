import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, datum, euro } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { BEGRIFFE, STAND, standRegel } from '../begriffe'
import Kennzahl from '../components/Kennzahl'
import Quotenverlauf, { reihenFarbe } from '../components/Quotenverlauf'
import { Segmente } from './Uebersicht'
import './Cockpit.css'

// Übersicht für Niederlassungs- und Bereichsleitung: Summen, Verläufe und Ausreißer statt einzelner Termine.
//   Niederlassung: „Wo haben wir ein Haftungsrisiko, und wird es besser?“
//   Bereich:       „Welches Objekt braucht mich, und wer liefert nicht?“
export default function Cockpit({ kontext }) {
  const [daten, setDaten] = useState(null)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    api(mitSicht('/api/cockpit', kontext)).then((d) => (d.success ? setDaten(d) : setFehler(d.message)))
  }, [kontext.sicht])

  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!daten) return <div className="laden">Lade Übersicht …</div>
  const Seite = { objekte: Objekte, bereiche: Bereiche, gewerke: Gewerke, entscheidungen: Entscheidungen }[kontext.unterseite] || Kennzahlen
  return <Seite kontext={kontext} daten={daten} />
}

const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`
const ohneCent = (betrag) => euro(betrag).replace(',00', '')
const quoteText = (q) => (q === null ? '–' : `${q} %`)
const quoteFarbe = (q, ziele) => (q === null ? undefined : q >= ziele.zielQuote ? 'gruen' : q >= ziele.eingreifenUnter ? 'gelb' : 'rot')
const trend = (n) => (n === null ? '–' : n === 0 ? '±0' : `${n > 0 ? '▲' : '▼'} ${Math.abs(n)}`)
const vormonat = (n) =>
  n === null ? 'kein Vergleich zum Vormonat' : n === 0 ? 'unverändert zum Vormonat' : `${trend(n)} ${Math.abs(n) === 1 ? 'Punkt' : 'Punkte'} zum Vormonat`

// Filter stehen in der Adresse; der Standardwert wird weggelassen
function useFilter() {
  const [suche, setSuche] = useSearchParams()
  const setze = (schluessel, wert, standard = 'alle') => {
    const neu = new URLSearchParams(suche)
    if (!wert || wert === standard) neu.delete(schluessel)
    else neu.set(schluessel, wert)
    setSuche(neu, { replace: true })
  }
  return [suche, setze]
}

function Kopf({ titel, children }) {
  return (
    <div className="seite__kopf">
      <div>
        <h1>{titel}</h1>
        <p className="untertitel">{children}</p>
      </div>
    </div>
  )
}

function Kennzahlen({ kontext, daten }) {
  const { kennzahlen: k, ziele, einheit, bereiche, entscheidungenOffen } = daten
  const istNiederlassung = einheit.typ === 'niederlassung'
  const adresse = (modul, unterseite, filter) => baueAdresse(kontext.basis, modul, unterseite, null, filter)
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
      ) : (
        <Kopf titel={einheit.name}>
          {mehrzahl(k.stand.eingreifen, 'Objekt braucht', 'Objekte brauchen')} Ihr Eingreifen.{' '}
          {mehrzahl(entscheidungenOffen.gesamt, 'Entscheidung wartet', 'Entscheidungen warten')} auf Sie.
        </Kopf>
      )}

      <div className="raster raster--4">
        <Kennzahl
          titel={BEGRIFFE.nachweisquote.name}
          wert={k.quote ?? '–'}
          einheit={k.quote === null ? '' : '%'}
          farbe={quoteFarbe(k.quote, ziele)}
          hinweis={`Ziel ${ziele.zielQuote} % · ${vormonat(k.zumVormonat)}`}
          info={BEGRIFFE.nachweisquote.erklaerung}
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
        {istNiederlassung ? (
          <Kennzahl
            titel="Objekte im Plan"
            wert={`${k.stand.im_plan} von ${k.stand.gesamt}`}
            hinweis={`eingreifen: ${k.stand.eingreifen}, beobachten: ${k.stand.beobachten}`}
            info={standRegel(ziele.eingreifenUnter)}
            to={adresse('uebersicht', 'bereiche')}
          />
        ) : (
          <Kennzahl
            titel="Ihre Entscheidungen"
            wert={entscheidungenOffen.gesamt}
            farbe={entscheidungenOffen.gesamt ? 'gelb' : undefined}
            hinweis={`davon ${mehrzahl(entscheidungenOffen.freigaben, 'Freigabe', 'Freigaben')} über ${ohneCent(ziele.freigabeGrenzeEur)}`}
            to={adresse('uebersicht', 'entscheidungen')}
          />
        )}
      </div>

      <Verlauf kontext={kontext} daten={daten} />
      {istNiederlassung && <Bereichskarten bereiche={bereiche} ziele={ziele} />}
    </div>
  )
}

// Verlauf und Überfälliges je Objekt; die Filter gelten für beide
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
  const max = Math.max(1, ...jeObjekt.map((o) => o.anzahl))
  return (
    <>
      <div className="filter" style={{ marginBottom: 0 }}>
        <Segmente titel="Zeitraum" wert={zeitraum} optionen={[['6', '6 Monate'], ['12', '12 Monate'], ['24', '24 Monate']]} onWahl={(w) => setze('zeitraum', w, '12')} />
        <label className="filter__wahl">
          Gewerk
          <select value={gewerk} onChange={(e) => setze('gewerk', e.target.value)}>
            <option value="alle">Alle Gewerke</option>
            {daten.gewerke.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          </select>
        </label>
        <Segmente titel="Leistung" wert={leistung} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={(w) => setze('leistung', w)} />
        <span className="leise">Gilt für die Diagramme und steht in der Adresse.</span>
      </div>
      {!verlauf ? (
        <div className="laden">Lade Diagramme …</div>
      ) : (
        <div className={istNiederlassung ? '' : 'raster raster--2'}>
          <section className="karte">
            <h2>Nachweisquote{istNiederlassung ? ' je Bereich' : ''}, letzte {zeitraum} Monate</h2>
            <p className="leise">Anteil fälliger Termine mit Nachweis, jeweils am Monatsende; zuletzt der Stand heute.</p>
            <Quotenverlauf reihen={verlauf.reihen} ziel={daten.ziele.zielQuote} />
          </section>
          {!istNiederlassung && (
            <section className="karte">
              <h2>Überfällige Termine je Objekt</h2>
              <p className="leise">Stand heute, zusammen {jeObjekt.reduce((s, o) => s + o.anzahl, 0)}. Ein Klick auf den Namen öffnet das Objekt.</p>
              <div className="objektbalken">
                {jeObjekt.map((o) => (
                  <div key={o.id} className="objektbalken__zeile" title={`${o.name}: ${o.anzahl} überfällig`}>
                    <Link to={baueAdresse(o.pfad, 'uebersicht')}>{o.name}</Link>
                    <span className="objektbalken__spur"><span style={{ width: `${(o.anzahl / max) * 100}%` }} /></span>
                    <span className="zahlspalte">{o.anzahl}</span>
                  </div>
                ))}
              </div>
              <Link to={baueAdresse(kontext.basis, 'uebersicht', 'objekte')}>Alle Objekte vergleichen</Link>
            </section>
          )}
        </div>
      )}
    </>
  )
}

function Bereichskarten({ bereiche, ziele }) {
  return (
    <section>
      <h2>Bereiche</h2>
      <div className="raster raster--3">
        {bereiche.map((b, i) => (
          <div key={b.id} className="karte bereichskarte">
            <div className="bereichskarte__kopf">
              <span className="bereichskarte__punkt" style={{ background: reihenFarbe(i) }} />
              <div><strong>{b.name}</strong><div className="leise">{mehrzahl(b.stand.gesamt, 'Objekt', 'Objekte')}</div></div>
              <span className={`bereichskarte__quote text-${quoteFarbe(b.quote, ziele) || 'leise'}`}>{quoteText(b.quote)}</span>
            </div>
            <dl>
              <dt>Zum Vormonat</dt><dd>{trend(b.zumVormonat)}</dd>
              <dt>SV-Prüfungen überfällig</dt><dd className={b.svUeberfaellig ? 'text-rot' : ''}>{b.svUeberfaellig}</dd>
              <dt>Objekte eingreifen / beobachten</dt><dd>{b.stand.eingreifen} / {b.stand.beobachten}</dd>
              <dt>Vergabe 6 Monate</dt><dd>{b.vergabe.gesichert} von {b.vergabe.gesamt}</dd>
            </dl>
            <Link className="btn btn--klein" to={baueAdresse(b.pfad, 'uebersicht')}>Bereich öffnen</Link>
          </div>
        ))}
      </div>
    </section>
  )
}

function Bereiche({ daten }) {
  return (
    <div className="seite cockpit">
      <Kopf titel="Bereiche und ihre Objekte">{standRegel(daten.ziele.eingreifenUnter)}</Kopf>
      <Bereichskarten bereiche={daten.bereiche} ziele={daten.ziele} />
      <Objekttabelle objekte={daten.objekte} ziele={daten.ziele} bereiche={daten.bereiche} />
    </div>
  )
}

function Objekte({ daten }) {
  return (
    <div className="seite cockpit">
      <Kopf titel={`Objekte im ${daten.einheit.name}`}>Ein Klick auf ein Objekt öffnet dessen Seite, so wie die Objektleitung sie sieht.</Kopf>
      <p className="leise" style={{ margin: 0 }}>{standRegel(daten.ziele.eingreifenUnter)}</p>
      <Objekttabelle objekte={daten.objekte} ziele={daten.ziele} />
    </div>
  )
}

const DRINGLICHKEIT = { eingreifen: 0, beobachten: 1, im_plan: 2 }

function Objekttabelle({ objekte, ziele, bereiche }) {
  const [suche, setze] = useFilter()
  const stand = STAND[suche.get('stand')] ? suche.get('stand') : 'alle'
  const sortierung = suche.get('sort') === 'quote' ? 'quote' : 'handlungsbedarf'
  const anzahl = (s) => objekte.filter((o) => s === 'alle' || o.stand === s).length
  const nachQuote = (a, b) => (a.quote ?? 101) - (b.quote ?? 101)
  const liste = objekte
    .filter((o) => stand === 'alle' || o.stand === stand)
    .sort((a, b) => (sortierung === 'quote' ? 0 : DRINGLICHKEIT[a.stand] - DRINGLICHKEIT[b.stand]) || nachQuote(a, b))
  const bereichName = bereiche && Object.fromEntries(bereiche.map((b) => [b.id, b.name]))
  const standOptionen = [['alle', 'Alle'], ['eingreifen', 'Eingreifen'], ['beobachten', 'Beobachten'], ['im_plan', 'Im Plan']]

  return (
    <section className="karte">
      <div className="filter">
        <Segmente titel="Stand" wert={stand} optionen={standOptionen.map(([id, text]) => [id, `${text} (${anzahl(id)})`])} onWahl={(w) => setze('stand', w)} />
        <Segmente titel="Sortieren" wert={sortierung} optionen={[['handlungsbedarf', 'Nach Handlungsbedarf'], ['quote', 'Nach Quote']]} onWahl={(w) => setze('sort', w, 'handlungsbedarf')} />
      </div>
      {liste.length === 0 ? (
        <div className="leer">Kein Objekt in dieser Auswahl.</div>
      ) : (
        <div className="tabelle-wrapper">
          <table className="objekttabelle">
            <thead>
              <tr>
                <th>Objekt</th>
                <th>Stand</th>
                {['Nachweis\u00adquote', '3 Monate', 'SV überfällig', 'Wartung überfällig', 'Vergabe 6 Monate', 'Prüffälle', 'Sicherheits\u00admängel'].map((t) => (
                  <th key={t} className="zahlspalte">{t}</th>
                ))}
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
                  <td className="zahlspalte">{trend(o.dreiMonate)}</td>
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

// Wo es hängt: Gewerk × Bereich. Jede Zahl führt zur Liste der Termine.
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
      <Kopf titel="Wo es hängt: Gewerk und Bereich">Anzahl Termine. Je kräftiger die Farbe, desto mehr. Eine Zahl führt zur Liste der Termine.</Kopf>
      <section className="karte">
        <div className="filter">
          <Segmente titel="Kennzahl" wert={metrik} optionen={[['ueberfaellig', 'Überfällig'], ['nicht-beauftragt', 'Nicht beauftragt']]} onWahl={(w) => setze('matrix', w, 'ueberfaellig')} />
        </div>
        <p>{gesamt === 0 ? `Nichts ist ${wort}.` : `${spitze.gewerk}: ${spitze.summe} von ${gesamt} Terminen ${wort}.`}</p>
        <div className="tabelle-wrapper">
          <table className={`matrix matrix--${metrik}`}>
            <thead>
              <tr><th>Gewerk</th>{matrix.spalten.map((s) => <th key={s.id} className="zahlspalte">{s.name}</th>)}<th className="zahlspalte">Summe</th></tr>
            </thead>
            <tbody>
              {matrix.zeilen.map((z) => (
                <tr key={z.gewerk}>
                  <td>{z.gewerk}</td>
                  {matrix.spalten.map((s) => <td key={s.id}><Zelle wert={z.werte[s.id] || 0} max={max} titel={`${z.gewerk}, ${s.name}`} wort={wort} to={baueAdresse(s.pfad, 'termine', liste, null, { gewerk: z.gewerk })} /></td>)}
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

const FALL = {
  freigabe: {
    farbe: 'gelb',
    link: 'Mangel ansehen',
    titel: (f) => `Angebot über ${ohneCent(f.betrag)}: ${f.titel}`,
    text: (f) => `${f.anlage || 'ohne Anlage'} · liegt über der Freigabegrenze von ${ohneCent(f.grenze)}`,
  },
  sv: {
    farbe: 'rot',
    link: 'Anlage öffnen',
    titel: (f) => `SV-Prüfung ${f.anlage} seit ${mehrzahl(f.tage, 'Tag', 'Tagen')} überfällig`,
    text: (f) => (f.firma ? `beauftragt bei ${f.firma}` : 'noch keine Firma beauftragt'),
  },
  prueffall: {
    farbe: 'blau',
    link: 'Prüffall ansehen',
    titel: (f) => `Prüffall seit ${mehrzahl(f.tage, 'Tag', 'Tagen')} offen: ${f.titel}`,
    text: () => 'der Nachweis zählt erst nach der Zuordnung',
  },
}

// Hochgestufte Fälle mit genau einer Aktion je Fall
function Entscheidungen({ kontext, daten }) {
  const [suche, setze] = useFilter()
  const [faelle, setFaelle] = useState(null)
  const [meldungen, setMeldungen] = useState({})
  const art = FALL[suche.get('art')] ? suche.get('art') : 'alle'
  useEffect(() => {
    api(mitSicht('/api/entscheidungen', kontext)).then((d) => setFaelle(d.entscheidungen || []))
  }, [kontext.sicht])

  async function ausfuehren(f) {
    const antwort =
      f.art === 'freigabe'
        ? await api(`/api/maengel/${f.mangelId}/freigeben`, { method: 'POST' })
        : await api('/api/erinnerungen', { method: 'POST', body: f.terminId ? { terminId: f.terminId } : { protokollId: f.protokollId } })
    setMeldungen((m) => ({ ...m, [f.schluessel]: antwort }))
    // Der erledigte Fall bleibt mit Bestätigung stehen, bis die Seite neu geladen wird
    if (antwort.success) setFaelle((liste) => liste.map((x) => (x.schluessel === f.schluessel ? { ...x, offen: false } : x)))
    kontext.aktualisieren()
  }

  if (!faelle) return <div className="laden">Lade Entscheidungen …</div>
  const { ziele } = daten
  const liste = faelle.filter((f) => art === 'alle' || f.art === art)

  return (
    <div className="seite cockpit">
      <Kopf titel="Ihre Entscheidungen">
        Hier landet nur, was PROOFM nach festen Regeln hochstuft: SV-Prüfung überfällig, Angebot über {ohneCent(ziele.freigabeGrenzeEur)}, Prüffall länger als {mehrzahl(ziele.prueffallTage, 'Tag', 'Tage')} offen.
      </Kopf>
      <div className="filter" style={{ marginBottom: 0 }}>
        <Segmente titel="Art" wert={art} optionen={[['alle', 'Alle'], ['freigabe', 'Freigaben'], ['sv', 'SV-Prüfung überfällig'], ['prueffall', 'Prüffälle']]} onWahl={(w) => setze('art', w)} />
      </div>
      <section className="karte">
        {liste.length === 0 ? (
          <div className="leer">✓ Nichts offen in dieser Auswahl.</div>
        ) : (
          <ul className="faelle">
            {liste.map((f) => {
              const texte = FALL[f.art]
              const meldung = meldungen[f.schluessel]
              return (
                <li key={f.schluessel}>
                  <span className={`faelle__punkt faelle__punkt--${f.offen ? texte.farbe : 'gruen'}`} />
                  <div className="faelle__text">
                    <strong>{texte.titel(f)}</strong>
                    <div>{f.objekt} · {texte.text(f)}</div>
                    <code className="leise">{f.adresse}</code>
                    {meldung && !meldung.success && <div className="meldung meldung--fehler">{meldung.message}</div>}
                  </div>
                  <div className="zeile">
                    <Link className="btn btn--klein" to={f.adresse}>{texte.link}</Link>
                    {f.offen ? (
                      <button className="btn btn--klein btn--primaer" onClick={() => ausfuehren(f)}>{f.art === 'freigabe' ? 'Freigeben' : 'Objektleitung erinnern'}</button>
                    ) : (
                      <span className="chip chip--gruen">✓ {meldung?.message || `erinnert am ${datum(f.erinnertAm)}`}</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <p className="leise" style={{ margin: 0 }}>
        Unter jedem Fall steht seine Adresse. Wer sie bekommt, landet direkt auf dem Mangel, der Anlage oder dem Prüffall. Ein erinnerter Fall steht nach 7 Tagen wieder als offen hier.
      </p>
    </div>
  )
}
