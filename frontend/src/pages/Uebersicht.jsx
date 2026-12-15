import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum, monatsname } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, BEGRIFFE, vergabeText } from '../begriffe'
import Kennzahl from '../components/Kennzahl'
import { ALTER, BILANZ, bilanzSatz, Bullet, Monatssaeulen, VORSCHAU } from '../components/Diagramme'
import Wochenchart, { wochenAus } from '../components/Wochenchart'
import InfoTipp from '../components/InfoTipp'
import { isoDatum, mehrzahl, quoteFarbe, trend, useFilter } from '../components/Leitung'
import './Uebersicht.css'

// Übersicht eines Objekts: „Was ist überfällig, was muss ich jetzt beauftragen?“ (Niederlassung und Bereich haben
// pages/Cockpit.jsx). Die Kennzahlen kommen aus demselben Backend wie das Objektblatt der Leitung, damit beide Seiten
// dieselben Werte zeigen. Gewerk und Leistung stehen in der Adresse (?gewerk=<Name>&art=sv|wartung) und gelten für die
// ganze Seite, wie in den Terminlisten.
export default function Uebersicht({ kontext }) {
  const [suche, setze] = useFilter()
  const [termine, setTermine] = useState(null)
  const [einstellungen, setEinstellungen] = useState(null)
  const [kennzahlen, setKennzahlen] = useState(null)
  const [northstar, setNorthstar] = useState(null)
  const [erinnerungen, setErinnerungen] = useState([])
  const gewerk = suche.get('gewerk') || null
  const art = ['sv', 'wartung'].includes(suche.get('art')) ? suche.get('art') : null

  useEffect(() => {
    api(mitSicht('/api/termine', kontext)).then((d) => setTermine(d.termine || []))
    api('/api/einstellungen').then((d) => setEinstellungen(d.einstellungen))
    api(mitSicht('/api/dashboard', kontext)).then((d) => setNorthstar(d.northstar))
    api(mitSicht('/api/erinnerungen', kontext)).then((d) => setErinnerungen(d.erinnerungen || []))
  }, [kontext.sicht])

  useEffect(() => {
    let aktuell = true
    const filter = new URLSearchParams({ gewerk: gewerk || 'alle', leistung: art || 'alle' })
    api(`/api/objekte/${kontext.objekt.id}/kennzahlen?${filter}`).then((d) => aktuell && d.success && setKennzahlen(d))
    return () => { aktuell = false }
  }, [kontext.sicht, gewerk, art])

  if (!termine || !einstellungen || !kennzahlen) return <div className="laden">Lade Übersicht …</div>

  const { kennzahlen: k, ziele } = kennzahlen
  const heute = isoDatum(new Date())
  const passt = (t) => (!gewerk || (t.gewerk || 'ohne Gewerk') === gewerk) && (!art || (art === 'sv' ? t.art === 'sv_pruefung' : t.art === 'wartung'))
  const auswahl = termine.filter(passt)
  const rot = auswahl.filter((t) => t.ampel === 'rot').sort((a, b) => a.faellig_am.localeCompare(b.faellig_am))
  const gelb = auswahl.filter((t) => t.ampel === 'gelb')
  const svRot = rot.filter((t) => t.art === 'sv_pruefung').length
  const prueffaelle = kontext.zaehler?.prueffaelle ?? 0
  const vorwarnung = einstellungen.vorwarnungMonate
  // Ziele in den Terminlisten tragen die Auswahl dieser Seite weiter
  const liste = (unterseite, filter) => baueAdresse(kontext.basis, 'termine', unterseite, null, { gewerk, art, ...filter })

  return (
    <div className="seite uebersicht">
      <ObjektKopf kontext={kontext} prueffaelle={prueffaelle} />

      {erinnerungen.length > 0 && <Erinnerungen liste={erinnerungen} basis={kontext.basis} />}

      <div className="filter" style={{ marginBottom: 0 }}>
        <label className="filter__wahl">
          Gewerk
          <select value={gewerk || 'alle'} onChange={(e) => setze('gewerk', e.target.value)}>
            <option value="alle">Alle Gewerke</option>
            {kennzahlen.gewerke.map((g) => <option key={g.slug} value={g.name}>{g.name}</option>)}
          </select>
        </label>
        <Segmente titel="Leistung" wert={art || 'alle'} optionen={[['alle', 'Alle'], ['sv', 'SV-Prüfung'], ['wartung', 'Wartung']]} onWahl={(w) => setze('art', w)} />
        <span className="leise">Die Auswahl gilt für Termine, Nachweisquote und Diagramme dieser Seite. Prüffälle sind Berichte und bleiben ungefiltert.</span>
      </div>

      <div className="raster raster--4">
        <Kennzahl
          titel={BEGRIFFE.ueberfaellig.name}
          wert={rot.length}
          farbe={rot.length ? 'rot' : 'gruen'}
          hinweis={rot.length ? `davon ${mehrzahl(svRot, 'SV-Prüfung', 'SV-Prüfungen')}, ältester seit ${mehrzahl(-rot[0].rest_tage, 'Tag', 'Tagen')}` : 'Frist abgelaufen, kein Nachweis'}
          info={BEGRIFFE.ueberfaellig.erklaerung}
          to={liste('ueberfaellig')}
        />
        <Kennzahl
          titel={BEGRIFFE.jetztBeauftragen.name}
          wert={gelb.length}
          farbe={gelb.length ? 'gelb' : undefined}
          hinweis={`Vorwarnzeit läuft, noch nicht beauftragt (Ihr Standard: ${vorwarnung} Monate)`}
          info={BEGRIFFE.jetztBeauftragen.erklaerung}
          to={liste('beauftragung-offen', { stand: 'jetzt' })}
        />
        <Kennzahl
          titel={BEGRIFFE.bittePruefen.name}
          wert={prueffaelle}
          farbe={prueffaelle ? 'blau' : undefined}
          hinweis="Berichte, die PROOFM nicht sicher zuordnet"
          info={BEGRIFFE.bittePruefen.erklaerung}
          to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle')}
        />
        <Kennzahl
          titel={BEGRIFFE.nachweisquote.name}
          wert={k.quote ?? '–'}
          einheit={k.quote === null ? '' : '%'}
          farbe={quoteFarbe(k.quote, ziele)}
          grafik={<Bullet wert={k.quote} ziel={ziele.zielQuote} grenze={ziele.eingreifenUnter} />}
          hinweis={`Ziel ${ziele.zielQuote} % · ${vormonat(k.zumVormonat)} · davon ${k.verspaetet} verspätet erfüllt`}
          info={BEGRIFFE.nachweisquote.erklaerung}
          to={baueAdresse(kontext.basis, 'berichte', 'rueckblick')}
        />
      </div>

      <div className="raster raster--2">
        <section className="karte">
          <h2>Offene Termine der nächsten 12 Monate</h2>
          <Vorschau termine={auswahl} heute={heute} vorwarnung={vorwarnung} ziel={(monat) => liste('vorschau', { monat })} />
        </section>
        <section className="karte">
          <h2>Nachweise nach Fälligkeitsmonat, letzte 12 Monate</h2>
          <p className="leise">{bilanzSatz(kennzahlen.bilanz)} Eine Säule mit fehlenden Nachweisen öffnet die überfälligen Termine dieses Monats.</p>
          <Monatssaeulen monate={kennzahlen.bilanz} segmente={BILANZ} ziel={ziele.zielQuote} to={(m) => (m.fehlt > 0 ? liste('ueberfaellig', { monat: m.monat }) : null)} />
        </section>
      </div>

      <div className="raster raster--2">
        <section className="karte">
          <h2>Überfällige Termine</h2>
          <UeberfaelligKurz rot={rot} basis={kontext.basis} />
          <Link to={liste('ueberfaellig')}>Alle überfälligen Termine mit Summen je Gewerk</Link>
        </section>
        {northstar && <Zuordnung northstar={northstar} />}
      </div>

      <section className="karte">
        <h2>Upload-Seite für Betriebe <InfoTipp text={BEGRIFFE.uploadSeite.erklaerung} /></h2>
        <UploadLink objekt={kontext.objekte.find((o) => o.id === kontext.objekt.id)} />
      </section>
    </div>
  )
}

const vormonat = (n) =>
  n === null ? 'kein Vergleich zum Vormonat' : n === 0 ? 'unverändert zum Vormonat' : `${trend(n)} ${Math.abs(n) === 1 ? 'Punkt' : 'Punkte'} zum Vormonat`

// Stand eines offenen Termins in der Vorschau (Reihenfolge und Farben: VORSCHAU in Diagramme.jsx)
const standVon = (t) => (t.vergeben ? 'beauftragt' : t.ampel === 'gelb' ? 'jetzt' : 'spaeter')

// Offene Termine je Monat ab dem laufenden Monat nach Stand; eine Säule öffnet die Vorschau dieses Monats
function Vorschau({ termine, heute, vorwarnung, ziel }) {
  const jetzt = new Date()
  const monate = Array.from({ length: 12 }, (_, i) => ({
    monat: isoDatum(new Date(jetzt.getFullYear(), jetzt.getMonth() + i, 1)).slice(0, 7),
    beauftragt: 0,
    jetzt: 0,
    spaeter: 0,
  }))
  const index = new Map(monate.map((m) => [m.monat, m]))
  for (const t of termine) {
    const m = t.status === 'offen' && t.faellig_am >= heute && index.get(t.faellig_am.slice(0, 7))
    if (m) m[standVon(t)]++
  }
  const s = monate.reduce((a, m) => ({ b: a.b + m.beauftragt, j: a.j + m.jetzt, x: a.x + m.spaeter }), { b: 0, j: 0, x: 0 })
  const gesamt = s.b + s.j + s.x
  return (
    <>
      <p className="leise">
        {gesamt === 0
          ? 'In den nächsten 12 Monaten ist für diese Auswahl nichts fällig.'
          : `${mehrzahl(gesamt, 'Termin ist', 'Termine sind')} fällig: ${s.b} beauftragt, ${s.j} jetzt zu beauftragen, ${s.x} vor Beginn der Vorwarnzeit. Eine Säule öffnet die Termine dieses Monats.`}
      </p>
      <Monatssaeulen
        monate={monate}
        segmente={VORSCHAU}
        kopf="Fällig im"
        titel={(m) => `Fällig im ${monatsname(m.monat, true)}`}
        spalte={{ titel: 'Nicht beauftragt', wert: (m) => m.jetzt + m.spaeter }}
        leer="In den nächsten 12 Monaten ist für diese Auswahl nichts fällig."
        to={(m) => (m.beauftragt + m.jetzt + m.spaeter > 0 ? ziel(m.monat) : null)}
        marke={vorwarnung < 12 ? { index: vorwarnung, text: `← Ihre Vorwarnzeit: ${vorwarnung} Monate` } : null}
      />
    </>
  )
}

// Altersklasse eines überfälligen Termins (Grenzen wie kennzahlen.ALTERSGRENZEN im Backend)
const alterVon = (t) => ALTER.find((a) => a.schluessel === (-t.rest_tage <= 30 ? 'bis30' : -t.rest_tage <= 90 ? 'bis90' : 'ueber90'))

// Die ältesten überfälligen Termine; die Anlage führt zur Anlagenseite
function UeberfaelligKurz({ rot, basis }) {
  if (rot.length === 0) return <div className="leer">✓ In der gewählten Auswahl ist nichts überfällig.</div>
  const gezeigt = rot.slice(0, 8)
  return (
    <>
      <p className="leise">
        {rot.length > gezeigt.length ? `Die ${gezeigt.length} ältesten von ${rot.length} überfälligen Terminen.` : `${mehrzahl(rot.length, 'überfälliger Termin', 'überfällige Termine')}, älteste zuerst.`}
      </p>
      <div className="tabelle-wrapper">
        <table>
          <thead><tr><th>Seit</th><th>Anlage und Leistung</th></tr></thead>
          <tbody>
            {gezeigt.map((t) => {
              const alter = alterVon(t)
              return (
                <tr key={t.id}>
                  <td className="text-rot" style={{ whiteSpace: 'nowrap' }} title={`Altersklasse: ${alter.name}`}>
                    <span className={`diagramm__farbe diagramm__farbe--${alter.klasse}`} /> {mehrzahl(-t.rest_tage, 'Tag', 'Tagen')}
                  </td>
                  <td>
                    <Link to={`${basis}/anlagen/${t.anlage_slug}`}>{t.anlage}</Link>
                    <div className="leise">
                      {t.art === 'sv_pruefung' ? <strong>{ART[t.art]}</strong> : ART[t.art]} · Frist {datum(t.faellig_am)} · {vergabeText(t)}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

// North Star des Projekts: Berichte, die PROOFM ohne Rückfrage zugeordnet hat
function Zuordnung({ northstar }) {
  const wochen = wochenAus(northstar.wochen)
  const auto = wochen.reduce((s, w) => s + w.auto, 0)
  const gesamt = wochen.reduce((s, w) => s + w.auto + w.rest, 0)
  return (
    <section className="karte">
      <h2>
        Automatisch zugeordnete Berichte je Kalenderwoche
        <InfoTipp text="Berichte, die PROOFM ohne Rückfrage einem Termin zugeordnet hat. Zentrale Erfolgskennzahl des Projekts (North Star)." />
      </h2>
      <p className="leise">
        {gesamt === 0 ? 'In den letzten 8 Wochen ist kein Bericht eingegangen.' : `${auto} von ${mehrzahl(gesamt, 'Bericht', 'Berichten')} der letzten 8 Wochen wurden ohne Rückfrage zugeordnet.`}{' '}
        {northstar.automatisierungsgrad !== null && `Seit Beginn ${northstar.automatisierungsgrad} % der zugeordneten Berichte.`}
      </p>
      <Wochenchart wochen={wochen} />
    </section>
  )
}

export function Segmente({ titel, wert, optionen, onWahl }) {
  return (
    <div className="segmente" role="group" aria-label={typeof titel === 'string' ? titel : undefined}>
      <span className="segmente__titel">{titel}</span>
      {optionen.map(([id, text]) => (
        <button key={id} type="button" className={`segment ${wert === id ? 'segment--aktiv' : ''}`} aria-pressed={wert === id} onClick={() => onWahl(id)}>
          {text}
        </button>
      ))}
    </div>
  )
}

function ObjektKopf({ kontext, prueffaelle }) {
  const objekt = kontext.objekte.find((o) => o.id === kontext.objekt.id)
  if (!objekt) return null
  return (
    <>
      {prueffaelle > 0 && <PrueffallBanner kontext={kontext} anzahl={prueffaelle} />}
      <div className="seite__kopf">
        <div>
          <h1>{objekt.name}</h1>
          <p className="untertitel">
            {[objekt.adresse, objekt.auftraggeber && `Auftraggeber: ${objekt.auftraggeber}`, `${objekt.zaehler?.anlagen ?? 0} Anlagen`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="zeile">
          <Link className="btn" to={baueAdresse(kontext.basis, 'nachweise', 'eingang')}>Protokoll hochladen</Link>
          <Link className="btn" to={baueAdresse(kontext.basis, 'anlagen', 'lv-import')}>LV einlesen</Link>
        </div>
      </div>
    </>
  )
}

// Erinnerungen der Bereichs- oder Niederlassungsleitung, deren Anlass noch besteht; je Fall nur die neueste
function Erinnerungen({ liste, basis }) {
  const faelle = [...new Map([...liste].reverse().map((e) => [`${e.termin_id}|${e.protokoll_id}`, e])).values()]
  return (
    <div className="banner banner--gelb" role="status">
      <span className="zahl zahl--gelb">{faelle.length}</span>
      <span>
        <strong>Ihre Leitung bittet um Klärung:</strong>
        {faelle.map((e) => (
          <div key={e.id}>
            {e.termin_id ? (
              <><Link to={`${basis}/anlagen/${e.anlage_slug}`}>{e.anlage}</Link>, {ART[e.leistung_art]} mit Frist {datum(e.faellig_am)}</>
            ) : (
              <>Prüffall <Link to={baueAdresse(basis, 'nachweise', 'prueffaelle', e.nummer)}>{e.dateiname}</Link></>
            )}{' '}
            <span className="leise">({e.von_name} am {datum(e.gesendet_am)})</span>
          </div>
        ))}
      </span>
    </div>
  )
}

// Prüffälle sind dort sichtbar, wo man arbeitet (R5)
export function PrueffallBanner({ kontext, anzahl }) {
  return (
    <div className="banner banner--blau" role="status">
      <span className="zahl zahl--blau">{anzahl}</span>
      <span>
        <strong>{anzahl === 1 ? '1 Bericht' : `${anzahl} Berichte`} bitte prüfen.</strong> PROOFM ist sich bei der Zuordnung nicht sicher.
      </span>
      <Link className="btn btn--klein btn--primaer" to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle')}>Jetzt prüfen</Link>
    </div>
  )
}

export function UploadLink({ objekt }) {
  const [kopiert, setKopiert] = useState(false)
  if (!objekt) return null
  const link = `${location.origin}/upload/${objekt.portal_token}`
  return (
    <>
      <p className="leise">{BEGRIFFE.uploadSeite.erklaerung}</p>
      <code className="upload-link">{link}</code>
      <div className="zeile">
        <button className="btn btn--klein" onClick={() => { navigator.clipboard?.writeText(link); setKopiert(true) }}>{kopiert ? '✓ Kopiert' : 'Link kopieren'}</button>
        <a className="btn btn--klein" href={link} target="_blank" rel="noreferrer">Öffnen ↗</a>
      </div>
    </>
  )
}
