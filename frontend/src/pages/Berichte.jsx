import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, datum, monatsname, zeitraumName, zyklusText } from '../api'
import { baueAdresse } from '../lib/adresse'
import { ART, ROLLE, mangelStatusText, vergabeText } from '../begriffe'
import { Objektfilter, gewaehltesObjekt } from '../components/Leitung'
import { Segmente } from './Uebersicht'
import './Berichte.css'

// Berichte als Druckansicht: „Als PDF speichern“ öffnet den Druckdialog des Browsers, gedruckt wird nur das Blatt.
//   …/berichte/rueckblick/2026          was war fällig, was ist nachgewiesen? Monat (2026-11), Quartal (2026-q4) oder Jahr
//   …/berichte/ausblick/2027-q1         welche Wartungen und SV-Prüfungen stehen an?
//   …/berichte/anlagenblatt/az-0417     eine Seite je Anlage für den Ordner vor Ort
export default function Berichte({ kontext }) {
  const [suche] = useSearchParams()
  // Leitung: ohne Auswahl der Bericht über alle Objekte der Ebene (objekt = null), sonst der des gewählten
  const objekt = kontext.objekt ? kontext.objekte.find((o) => o.id === kontext.objekt.id) : gewaehltesObjekt(kontext, suche)
  if (kontext.objekte.length === 0) return <div className="seite"><div className="leer">Noch kein Objekt angelegt.</div></div>
  const Seite = { anlagenblatt: Anlagenblatt, ausblick: Ausblick }[kontext.unterseite] || Rueckblick
  return <Seite key={objekt?.id} kontext={kontext} objekt={objekt} />
}

// dateiname: Vorschlag des Druckdialogs beim Speichern als PDF (der Browser nimmt den Seitentitel)
function Werkzeuge({ titel, text, dateiname, kontext, objekt, children }) {
  function drucken() {
    const bisher = document.title
    document.title = dateiname
    window.print()
    document.title = bisher
  }
  return (
    <div className="seite__kopf nicht-drucken">
      <div>
        <h1>{titel}</h1>
        <p className="untertitel">{text}</p>
      </div>
      <div className="zeile">
        {kontext.leitung && <Objektfilter kontext={kontext} objekt={objekt} alle={kontext.bereichWahl ? `Alle in ${kontext.bereichWahl.name}` : 'Alle Objekte'} />}
        {children}
        <button className="btn btn--primaer" onClick={drucken}>Als PDF speichern</button>
      </div>
    </div>
  )
}

function Blattkopf({ niederlassung, titel, children }) {
  return (
    <header className="blatt__kopf">
      <div>
        {niederlassung && <div className="blatt__leise">{niederlassung}</div>}
        <h2>{titel}</h2>
        <div className="blatt__leise">{children}</div>
      </div>
      <div className="blatt__logo">✓ PROOFM</div>
    </header>
  )
}

const STAND = {
  fristgerecht: (t) => `${datum(t.nachgewiesen_am)}, fristgerecht`,
  verspaetet: (t) => `${datum(t.nachgewiesen_am)}, verspätet`,
  klaerung: () => 'Bericht liegt vor, Zuordnung in Klärung',
  fehlt: () => 'Nachweis fehlt',
  offen: () => 'noch nicht fällig',
}

function Termintabelle({ termine, mitObjekt }) {
  return (
    <table>
      <thead><tr>{mitObjekt && <th>Objekt</th>}<th>Anlage</th><th>Pflicht</th><th>Frist</th><th>Nachweis</th></tr></thead>
      <tbody>
        {termine.map((t) => (
          <tr key={t.id}>
            {mitObjekt && <td>{t.objekt}</td>}
            <td>{t.anlage}</td>
            <td>{ART[t.art]}</td>
            <td>{datum(t.faellig_am)}</td>
            <td className={t.stand === 'fehlt' ? 'blatt__fehlt' : ''}>{STAND[t.stand](t)}{t.maengel > 0 && `, ${t.maengel} ${t.maengel === 1 ? 'Mangel' : 'Mängel'}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Lädt Rückblick oder Ausblick. Ohne Zeitraum in der Adresse wählt das Backend: letzter Monat bzw. nächstes Quartal.
// wofuer: "objektId=1" oder "einheitId=3"
function useBericht(art, wofuer, zeitraum) {
  const [daten, setDaten] = useState({})
  useEffect(() => {
    let aktuell = true
    api(`/api/berichte/${art}?${wofuer}${zeitraum ? `&zeitraum=${zeitraum}` : ''}`).then((d) => {
      if (aktuell) setDaten(d.success ? { bericht: d.bericht } : { fehler: d.message })
    })
    return () => { aktuell = false }
  }, [art, wofuer, zeitraum])
  return daten
}

// Monat, Quartal oder Jahr und der Zeitraum selbst. Beide Listen beginnen mit dem laufenden Zeitraum; vorausgewählt wird
// der zweite, also der letzte abgeschlossene (Rückblick) bzw. der nächste (Ausblick).
function Zeitraumwahl({ bericht, kontext, objekt }) {
  const navigate = useNavigate()
  const { art, schluessel } = bericht.zeitraum
  const oeffne = (z) =>
    navigate(baueAdresse(kontext.basis, 'berichte', kontext.unterseite, z, kontext.leitung ? { bereich: kontext.bereichWahl?.slug, objekt: objekt?.slug } : null))
  const liste = bericht.zeitraeume[art]
  return (
    <>
      <Segmente
        titel="Zeitraum"
        wert={art}
        optionen={[['monat', 'Monat'], ['quartal', 'Quartal'], ['jahr', 'Jahr']]}
        onWahl={(neu) => neu !== art && oeffne(bericht.zeitraeume[neu][1] || bericht.zeitraeume[neu][0])}
      />
      <select aria-label="Zeitraum wählen" value={schluessel} onChange={(e) => oeffne(e.target.value)}>
        {(liste.includes(schluessel) ? liste : [schluessel, ...liste]).map((z) => <option key={z} value={z}>{zeitraumName(z)}</option>)}
      </select>
    </>
  )
}

const fuer = (objekt, kontext) => (objekt ? `objektId=${objekt.id}` : kontext.sicht)
const objektZeile = (b) =>
  b.einheit
    ? [b.einheit.name, b.jeBereich.length > 0 && `${b.jeBereich.length} Bereiche`, `${b.einheit.objekte} ${b.einheit.objekte === 1 ? 'Objekt' : 'Objekte'}`].filter(Boolean).join(' · ')
    :[b.objekt.name, b.objekt.adresse, b.objekt.auftraggeber && `für ${b.objekt.auftraggeber}`].filter(Boolean).join(' · ')
const BERICHT_TITEL = { monat: 'Monatsbericht', quartal: 'Quartalsbericht', jahr: 'Jahresbericht' }

function Blattfuss({ bericht, kontext }) {
  const person = bericht.einheit ? `${ROLLE[kontext.session.oberflaeche]} ${kontext.session.user.name}` : bericht.objekt.objektleitung && `Objektleitung ${bericht.objekt.objektleitung}`
  return <footer className="blatt__leise">Erstellt mit PROOFM am {datum(bericht.stand)}{person ? ` · ${person}` : ''}</footer>
}

function Rueckblick({ kontext, objekt }) {
  const { bericht, fehler } = useBericht('rueckblick', fuer(objekt, kontext), kontext.kennung)
  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!bericht) return <div className="laden">Lade Bericht …</div>
  const { zeitraum, zahlen } = bericht
  const name = zeitraumName(zeitraum.schluessel)
  const titel = `${BERICHT_TITEL[zeitraum.art]} ${name.replace('Jahr ', '')}`

  return (
    <div className="seite">
      <Werkzeuge titel="Rückblick" text={`Für Auftraggeber und Property Management. Stand der Daten: ${datum(bericht.stand)}.`} dateiname={`${titel} ${objekt?.name || (kontext.bereichWahl || kontext.einheit).name}`} kontext={kontext} objekt={objekt}>
        <Zeitraumwahl bericht={bericht} kontext={kontext} objekt={objekt} />
      </Werkzeuge>

      <article className="blatt">
        <Blattkopf niederlassung={bericht.niederlassung} titel={titel}>{objektZeile(bericht)}</Blattkopf>
        {(bericht.datenAb || bericht.laeuft) && (
          <p className="blatt__leise">
            {[bericht.datenAb && `${bericht.einheit ? 'Die Wartungspläne in PROOFM beginnen frühestens' : 'Der Wartungsplan in PROOFM beginnt'} am ${datum(bericht.datenAb)}, frühere Wartungen sind nicht enthalten.`, bericht.laeuft && `Der Zeitraum läuft noch bis ${datum(zeitraum.bis)}.`].filter(Boolean).join(' ')}
          </p>
        )}

        <dl className="blatt__zahlen">
          <div><dt>Nachweisquote am {datum(bericht.stichtag)}</dt><dd>{bericht.quote === null ? '–' : `${bericht.quote} %`}</dd></div>
          <div><dt>Termine mit Frist im Zeitraum</dt><dd>{zahlen.termine}</dd></div>
          <div><dt>davon nachgewiesen</dt><dd>{zahlen.nachgewiesen}</dd></div>
          <div><dt>offene Mängel am {datum(bericht.stichtag)}</dt><dd>{zahlen.maengelOffen}</dd></div>
        </dl>

        {bericht.jeBereich.length > 0 && <Summentabelle titel="Nach Bereich" spalte="Bereich" quote="Quote" mitMaengel zeilen={bericht.jeBereich} />}
        {bericht.jeObjekt.length > 0 && <Summentabelle titel="Nach Objekt" spalte="Objekt" quote="Quote" mitMaengel zeilen={bericht.jeObjekt} />}
        {bericht.jeGewerk.length > 0 && <Summentabelle titel="Nach Gewerk" spalte="Gewerk" zeilen={bericht.jeGewerk.map((g) => ({ ...g, name: g.gewerk }))} />}
        {bericht.jeMonat.length > 0 && <Summentabelle titel="Nach Monat" spalte="Monat" quote="Quote Monatsende" zeilen={bericht.jeMonat.map((m) => ({ ...m, name: monatsname(m.monat, true) }))} />}
        {(bericht.einheit || zeitraum.art !== 'monat') && (
          <p className="blatt__leise">Verspätet: erst nach der Frist durchgeführt. Die Quote zum Ende eines Zeitraums zählt nur Nachweise, die bis dahin in PROOFM eingegangen waren.</p>
        )}

        {bericht.einheit ? (
          <>
            <h3>SV-Prüfungen ohne Nachweis</h3>
            {bericht.svOffen.length === 0 ? <p>Für jede fällige SV-Prüfung liegt ein Nachweis vor.</p> : <Termintabelle termine={bericht.svOffen} mitObjekt />}
          </>
        ) : (
          <>
            <h3>Wartungen und Prüfungen mit Frist im {name}</h3>
            {bericht.termine.length === 0 ? <p>In diesem Zeitraum war nichts fällig.</p> : <Termintabelle termine={bericht.termine} />}

            {bericht.rueckstand.length > 0 && (
              <>
                <h3>Noch offen von früher</h3>
                <Termintabelle termine={bericht.rueckstand} />
              </>
            )}
          </>
        )}

        <h3>{bericht.einheit ? 'Erhebliche Mängel' : 'Mängel'}</h3>
        {bericht.maengel.length === 0 ? (
          <p>Keine {bericht.einheit ? 'erheblichen ' : ''}Mängel in diesem Zeitraum.</p>
        ) : (
          <table>
            <thead><tr><th>Nummer</th><th>Mangel</th><th>Heutiger Stand</th><th>Frist</th></tr></thead>
            <tbody>
              {bericht.maengel.map((m) => (
                <tr key={m.id}>
                  <td className="blatt__nummer">{m.nummer}</td>
                  <td>{bericht.einheit && <strong>{m.objekt}<br /></strong>}{m.anlage ? `${m.anlage}: ` : ''}{m.beschreibung}</td>
                  <td>{m.abgeschlossen_am ? `abgeschlossen am ${datum(m.abgeschlossen_am)}` : mangelStatusText(m.status)}</td>
                  <td>{datum(m.frist)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!bericht.einheit && (
          <>
            <h3>Ausblick bis {datum(bericht.ausblickBis)}: SV-Prüfungen und offene Vergaben</h3>
            {bericht.ausblick.length === 0 ? <p>Keine SV-Prüfung steht an, alle Leistungen sind beauftragt.</p> : <Ausblicktabelle termine={bericht.ausblick} />}
          </>
        )}
        <Blattfuss bericht={bericht} kontext={kontext} />
      </article>
    </div>
  )
}

// quote: Überschrift der Spalte mit der Nachweisquote; ohne sie entfällt die Spalte
function Summentabelle({ titel, spalte, zeilen, quote, mitMaengel }) {
  return (
    <>
      <h3>{titel}</h3>
      <table className="blatt__summen">
        <thead><tr><th>{spalte}</th><th>Termine</th><th>Nachgewiesen</th><th>verspätet</th><th>fehlt</th>{quote && <th>{quote}</th>}{mitMaengel && <th>offene Mängel</th>}</tr></thead>
        <tbody>
          {zeilen.map((z) => (
            <tr key={z.name}>
              <td>{z.name}</td><td>{z.termine}</td><td>{z.nachgewiesen}</td><td>{z.verspaetet}</td><td className={z.offen ? 'blatt__fehlt' : ''}>{z.offen}</td>
              {quote && <td>{z.quote === null ? '–' : `${z.quote} %`}</td>}
              {mitMaengel && <td>{z.maengelOffen}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function Ausblicktabelle({ termine, mitObjekt }) {
  return (
    <table>
      <thead><tr><th>Frist</th>{mitObjekt && <th>Objekt</th>}<th>Anlage</th><th>Pflicht</th><th>Beauftragt</th></tr></thead>
      <tbody>
        {termine.map((t) => (
          <tr key={t.id}>
            <td>{datum(t.faellig_am)}</td>
            {mitObjekt && <td>{t.objekt}</td>}
            <td>{t.anlage}</td>
            <td>{ART[t.art]}<div className="blatt__leise">{t.leistung}</div></td>
            <td className={t.firma ? '' : 'blatt__fehlt'}>{t.firma || 'noch offen'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Was steht an? Zum Planen und für das Gespräch mit dem Auftraggeber, z. B. über das erste Quartal
function Ausblick({ kontext, objekt }) {
  const { bericht, fehler } = useBericht('ausblick', fuer(objekt, kontext), kontext.kennung)
  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!bericht) return <div className="laden">Lade Ausblick …</div>
  const { zeitraum, zahlen } = bericht
  const name = zeitraumName(zeitraum.schluessel)
  const titel = `Ausblick ${name.replace('Jahr ', '')}`
  const sv = bericht.termine.filter((t) => t.art === 'sv_pruefung')
  const wartungen = bericht.termine.filter((t) => t.art !== 'sv_pruefung')

  return (
    <div className="seite">
      <Werkzeuge titel="Ausblick" text="Welche Wartungen und SV-Prüfungen stehen an, und wer ist beauftragt?" dateiname={`${titel} ${objekt?.name || (kontext.bereichWahl || kontext.einheit).name}`} kontext={kontext} objekt={objekt}>
        <Zeitraumwahl bericht={bericht} kontext={kontext} objekt={objekt} />
      </Werkzeuge>

      <article className="blatt">
        <Blattkopf niederlassung={bericht.niederlassung} titel={titel}>{objektZeile(bericht)}</Blattkopf>
        {(bericht.ab > zeitraum.von || bericht.geplantBis || bericht.ueberfaellig > 0) && (
          <p className="blatt__leise">
            {[
              bericht.ab > zeitraum.von && `Der Zeitraum läuft schon, gezeigt wird alles ab heute (${datum(bericht.ab)}).`,
              bericht.geplantBis && `Der Terminplan reicht bis ${datum(bericht.geplantBis)}, spätere Termine fehlen noch.`,
              bericht.ueberfaellig > 0 && `Dazu ${bericht.ueberfaellig === 1 ? 'kommt 1 heute überfälliger Termin' : `kommen ${bericht.ueberfaellig} heute überfällige Termine`}, siehe Rückblick.`,
            ].filter(Boolean).join(' ')}
          </p>
        )}

        <dl className="blatt__zahlen">
          <div><dt>Termine</dt><dd>{zahlen.termine}</dd></div>
          <div><dt>SV-Prüfungen</dt><dd>{zahlen.svPruefungen}</dd></div>
          <div><dt>Wartungen und Sonstiges</dt><dd>{zahlen.wartungen}</dd></div>
          <div><dt>noch nicht beauftragt</dt><dd>{zahlen.nichtBeauftragt}</dd></div>
        </dl>

        {[...bericht.jeBereich, ...bericht.jeObjekt].length > 0 && (
          <>
            <h3>{bericht.jeBereich.length ? 'Nach Bereich' : 'Nach Objekt'}</h3>
            <table className="blatt__summen">
              <thead><tr><th>{bericht.jeBereich.length ? 'Bereich' : 'Objekt'}</th><th>Termine</th><th>SV-Prüfungen</th><th>Wartungen und Sonstiges</th><th>nicht beauftragt</th></tr></thead>
              <tbody>
                {[...bericht.jeBereich, ...bericht.jeObjekt].map((o) => (
                  <tr key={o.name}><td>{o.name}</td><td>{o.termine}</td><td>{o.svPruefungen}</td><td>{o.wartungen}</td><td className={o.nichtBeauftragt ? 'blatt__fehlt' : ''}>{o.nichtBeauftragt}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <h3>SV-Prüfungen</h3>
        {sv.length === 0 ? <p>In diesem Zeitraum steht keine SV-Prüfung an.</p> : <Ausblicktabelle termine={sv} mitObjekt={Boolean(bericht.einheit)} />}
        {bericht.einheit ? (
          <>
            <h3>Andere Leistungen, noch nicht beauftragt</h3>
            {wartungen.length === 0 ? <p>Alle anderen Leistungen sind beauftragt.</p> : <Ausblicktabelle termine={wartungen} mitObjekt />}
          </>
        ) : (
          <>
            <h3>Wartungen und sonstige Leistungen</h3>
            {wartungen.length === 0 ? <p>In diesem Zeitraum steht keine Wartung an.</p> : <Ausblicktabelle termine={wartungen} />}
          </>
        )}
        <Blattfuss bericht={bericht} kontext={kontext} />
      </article>
    </div>
  )
}

function Anlagenblatt({ kontext, objekt }) {
  const navigate = useNavigate()
  const [anlagen, setAnlagen] = useState(null)
  const [anlage, setAnlage] = useState(null)
  useEffect(() => { api(`/api/objekte/${objekt.id}`).then((d) => setAnlagen(d.objekt?.anlagen || [])) }, [objekt.id])
  const gewaehlt = anlagen && (kontext.kennung ? anlagen.find((a) => a.slug === kontext.kennung) : anlagen[0])
  useEffect(() => {
    if (gewaehlt) api(`/api/anlagen/${gewaehlt.id}`).then((d) => setAnlage(d.anlage))
  }, [gewaehlt?.id])

  if (!anlagen) return <div className="laden">Lade Anlagen …</div>
  if (!gewaehlt) {
    return <div className="seite"><section className="karte"><div className="leer">{anlagen.length ? 'Diese Anlage gibt es in dem Objekt nicht.' : 'Dieses Objekt hat noch keine Anlagen.'}</div></section></div>
  }
  if (anlage?.id !== gewaehlt.id) return <div className="laden">Lade Anlagenblatt …</div>

  const naechster = (l) => l.termine.find((t) => t.status === 'offen')
  const grenze = new Date()
  grenze.setMonth(grenze.getMonth() - 24)
  const ab = grenze.toISOString().slice(0, 10)
  const nachweise = anlage.leistungen
    .flatMap((l) => l.termine.filter((t) => t.status === 'nachgewiesen' && t.nachgewiesen_am >= ab))
    .sort((a, b) => b.nachgewiesen_am.localeCompare(a.nachgewiesen_am))
  const stammdaten = [
    ['Equipment-Nr.', anlage.equipment_nr], ['Hersteller', anlage.hersteller], ['Baujahr', anlage.baujahr], ['Standort', anlage.standort],
    ['Prüforganisation', anlage.pruforganisation], ['Ansprechpartner', anlage.ansprechpartner],
  ]

  return (
    <div className="seite">
      <Werkzeuge titel="Anlagenblatt" text="Eine Seite je Anlage, zum Abheften im Ordner vor Ort und für Begehungen mit dem Sachverständigen." dateiname={`Anlagenblatt ${gewaehlt.bezeichnung}`} kontext={kontext} objekt={objekt}>
        <select
          aria-label="Anlage"
          value={gewaehlt.slug}
          onChange={(e) => navigate(baueAdresse(kontext.basis, 'berichte', 'anlagenblatt', e.target.value, kontext.objekt ? null : { objekt: objekt.slug }))}
        >
          {anlagen.map((a) => <option key={a.id} value={a.slug}>{a.bezeichnung}</option>)}
        </select>
      </Werkzeuge>

      <article className="blatt">
        <Blattkopf titel={anlage.bezeichnung}>{[objekt.name, objekt.adresse].filter(Boolean).join(' · ')}</Blattkopf>
        <dl className="blatt__stammdaten">
          {stammdaten.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '–'}</dd></div>)}
        </dl>

        <h3>Pflichten</h3>
        <table>
          <thead><tr><th>Pflicht</th><th>Grundlage</th><th>Turnus</th><th>Ausführung</th><th>Nächste Frist</th></tr></thead>
          <tbody>
            {anlage.leistungen.map((l) => (
              <tr key={l.id}>
                <td>{ART[l.art]}<div className="blatt__leise">{l.leistung}</div></td>
                <td>{l.norm || '–'}</td>
                <td>{zyklusText(l.zyklus_monate)}</td>
                <td>{l.nachunternehmer_firma || l.kostenstelle ? vergabeText(l) : 'noch offen'}</td>
                <td className={naechster(l)?.ampel === 'rot' ? 'blatt__fehlt' : ''}>{datum(naechster(l)?.faellig_am)}{naechster(l)?.ampel === 'rot' && ', überfällig'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>Nachweise der letzten 24 Monate</h3>
        {nachweise.length === 0 ? (
          <p>Noch keine Nachweise in PROOFM.</p>
        ) : (
          <table>
            <thead><tr><th>Durchgeführt</th><th>Pflicht</th><th>Durch</th><th>Mängel</th></tr></thead>
            <tbody>
              {nachweise.map((t) => {
                const maengel = anlage.maengel.filter((m) => m.protokoll_id === t.protokoll_id)
                return (
                  <tr key={t.id}>
                    <td>{datum(t.nachgewiesen_am)}</td>
                    <td>{ART[t.art]}</td>
                    <td>{t.vergeben ? vergabeText(t) : '–'}</td>
                    <td>{maengel.length === 0 ? 'keine' : maengel.map((m) => `${m.nummer}, ${mangelStatusText(m.status)}`).join('; ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <footer className="blatt__leise">Für den Ordner vor Ort. Gedruckt aus PROOFM am {datum(new Date().toISOString())}.</footer>
      </article>
    </div>
  )
}
