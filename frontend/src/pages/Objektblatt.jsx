import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse } from '../lib/adresse'
import { BEGRIFFE, STAND } from '../begriffe'
import Kennzahl from '../components/Kennzahl'
import { BILANZ, Bullet, Monatssaeulen } from '../components/Diagramme'
import { mehrzahl, quoteFarbe } from '../components/Leitung'
import { Fallliste } from './Entscheidungen'
import './Cockpit.css'

// Ein Objekt aus Sicht der Leitung: Stand und Handlungsbedarf. Anlagen, Nachweise und LV bleiben bei der
// Objektleitung; Termine, Mängel und Berichte öffnen sich auf der eigenen Ebene, gefiltert auf das Objekt.
export default function Objektblatt({ kontext }) {
  const navigate = useNavigate()
  const [daten, setDaten] = useState(null)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    api(`/api/objektblatt/${kontext.objekt.id}`).then((d) => (d.success ? setDaten(d) : setFehler(d.message)))
  }, [kontext.objekt.id])
  if (fehler) return <div className="seite"><div className="meldung meldung--fehler">{fehler}</div></div>
  if (!daten) return <div className="laden">Lade Objekt …</div>

  const { objekt: o, ziele, gewerke, faelle } = daten
  // Die Niederlassung sieht zu; Objekte zuweisen, löschen, freigeben und erinnern tut die Bereichsleitung
  const nurLesen = kontext.leitung === 'niederlassung'
  // Termine, Mängel und Berichte öffnen sich auf der eigenen Ebene, gefiltert auf das Objekt (und seinen Bereich)
  const adresse = (modul, unterseite, kennung, filter) => baueAdresse(kontext.basis, modul, unterseite, kennung, { bereich: nurLesen ? o.pfad.split('/')[2] : null, objekt: o.slug, ...filter })
  // Ein Angebot zur Freigabe öffnet die Niederlassung unter ihren erheblichen Mängeln
  const faelleFuerSicht = nurLesen ? faelle.map((f) => (f.art === 'freigabe' ? { ...f, adresse: adresse('maengel', 'erheblich', f.adresse.split('/').pop()) } : f)) : faelle

  async function loeschen() {
    if (!confirm(`Objekt „${o.name}“ einschließlich aller Anlagen, Termine und Berichte löschen?`)) return
    const antwort = await api(`/api/objekte/${o.id}`, { method: 'DELETE' })
    if (!antwort.success) return setFehler(antwort.message || 'Löschen fehlgeschlagen.')
    kontext.aktualisieren()
    navigate(baueAdresse(kontext.basis, 'uebersicht'))
  }

  return (
    <div className="seite cockpit">
      <div className="seite__kopf">
        <div>
          <h1>{o.name} {o.anlagen > 0 && <span className={`chip ${STAND[o.stand][0]}`}>{STAND[o.stand][1]}</span>}</h1>
          <p className="untertitel">{[o.adresse, o.auftraggeber && `Auftraggeber: ${o.auftraggeber}`].filter(Boolean).join(' · ')}</p>
          <p className="untertitel">
            {o.objektleitung ? (
              <>Objektleitung: {o.objektleitung}{o.objektleitungEmail && <>, <a href={`mailto:${o.objektleitungEmail}`}>{o.objektleitungEmail}</a></>}</>
            ) : (
              <>Keine Objektleitung zugeordnet.{!nurLesen && <> <Link to={baueAdresse(kontext.einheit.pfad, 'objekte', 'objektleitungen')}>Zuweisen</Link></>}</>
            )}
          </p>
        </div>
        <div className="zeile">
          <Link className="btn" to={adresse('termine', 'vorschau')}>Termine</Link>
          <Link className="btn" to={adresse('nachunternehmer', 'wer-macht-was')}>Nachunternehmer</Link>
          <Link className="btn btn--primaer" to={adresse('berichte', 'rueckblick')}>Bericht erstellen</Link>
        </div>
      </div>

      {o.anlagen === 0 ? (
        <section className="karte"><div className="leer">Für dieses Objekt wurde noch kein Leistungsverzeichnis eingelesen. Das Einlesen erfolgt durch die Objektleitung unter Anlagen › LV einlesen.</div></section>
      ) : (
        <>
          <div className="raster raster--4">
            <Kennzahl titel={BEGRIFFE.nachweisquote.name} wert={o.quote ?? '–'} einheit={o.quote === null ? '' : '%'} farbe={quoteFarbe(o.quote, ziele)} grafik={<Bullet wert={o.quote} ziel={ziele.zielQuote} grenze={ziele.eingreifenUnter} />} hinweis={`Ziel ${ziele.zielQuote} % · davon ${o.verspaetet} verspätet erfüllt`} info={BEGRIFFE.nachweisquote.erklaerung} />
            <Kennzahl titel={BEGRIFFE.ueberfaellig.name} wert={o.ueberfaellig} farbe={o.ueberfaellig ? 'rot' : 'gruen'} hinweis={`davon ${mehrzahl(o.svUeberfaellig, 'SV-Prüfung', 'SV-Prüfungen')}`} to={adresse('termine', 'ueberfaellig')} />
            <Kennzahl titel={BEGRIFFE.vergabeGesichert.name} wert={o.vergabe.prozent ?? '–'} einheit={o.vergabe.prozent === null ? '' : '%'} hinweis={`${o.vergabe.gesichert} von ${o.vergabe.gesamt} Terminen der nächsten 6 Monate`} info={BEGRIFFE.vergabeGesichert.erklaerung} to={adresse('termine', 'beauftragung-offen')} />
            <Kennzahl titel="Offene Mängel" wert={o.maengelOffen} farbe={o.sicherheitsmaengel ? 'gelb' : undefined} hinweis={`davon ${o.sicherheitsmaengel} erheblich und nicht behoben`} to={adresse('maengel', 'nach-objekt')} />
          </div>

          <section className="karte">
            <h2>{nurLesen ? 'In Zuständigkeit der Bereichsleitung' : 'Handlungsbedarf'}</h2>
            <Fallliste faelle={faelleFuerSicht} ohneObjekt nurLesen={nurLesen} onGeaendert={kontext.aktualisieren} />
          </section>

          <div className="raster raster--2">
            <section className="karte">
              <h2>Nachweise nach Fälligkeitsmonat, letzte 12 Monate</h2>
              <p className="leise">Eine Säule mit fehlenden Nachweisen öffnet die überfälligen Termine dieses Monats.</p>
              <Monatssaeulen monate={daten.bilanz} segmente={BILANZ} ziel={ziele.zielQuote} to={(m) => (m.fehlt > 0 ? adresse('termine', 'ueberfaellig', null, { monat: m.monat }) : null)} />
            </section>
            <section className="karte">
              <h2>Nach Gewerk</h2>
              <div className="tabelle-wrapper">
                <table>
                  <thead><tr><th>Gewerk</th><th className="zahlspalte">Überfällig</th><th className="zahlspalte">Ansteht</th><th className="zahlspalte">Nicht beauftragt</th></tr></thead>
                  <tbody>
                    {gewerke.map((g) => (
                      <tr key={g.gewerk}>
                        <td>{g.gewerk}<div className="leise">{g.firmen.join(', ') || 'keine Firma beauftragt'}</div></td>
                        <td className={`zahlspalte ${g.ueberfaellig ? 'text-rot' : ''}`}>{g.ueberfaellig}</td>
                        <td className="zahlspalte">{g.anstehend}</td>
                        <td className={`zahlspalte ${g.nichtBeauftragt ? 'text-gelb' : ''}`}>{g.nichtBeauftragt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="leise">„Ansteht“ und „Nicht beauftragt“ beziehen sich auf die nächsten 6 Monate.</p>
            </section>
          </div>
        </>
      )}
      {!nurLesen && <div><button className="btn btn--klein btn--gefahr" onClick={loeschen}>Objekt löschen</button></div>}
    </div>
  )
}
