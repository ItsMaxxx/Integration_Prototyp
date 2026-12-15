import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { baueAdresse } from '../lib/adresse'
import { BEGRIFFE, STAND } from '../begriffe'
import Kennzahl from '../components/Kennzahl'
import Quotenverlauf from '../components/Quotenverlauf'
import { mehrzahl, quoteFarbe } from '../components/Leitung'
import { Fallliste } from './Entscheidungen'
import './Cockpit.css'

// Ein Objekt aus Sicht der Leitung: Wie steht es da, und was braucht sie? Anlagen, Nachweise und LV bleiben bei der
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
  const adresse = (modul, unterseite, kennung) => baueAdresse(kontext.basis, modul, unterseite, kennung, { bereich: nurLesen ? o.pfad.split('/')[2] : null, objekt: o.slug })
  // Ein Angebot zur Freigabe öffnet die Niederlassung unter ihren erheblichen Mängeln
  const faelleFuerSicht = nurLesen ? faelle.map((f) => (f.art === 'freigabe' ? { ...f, adresse: adresse('maengel', 'erheblich', f.adresse.split('/').pop()) } : f)) : faelle

  async function loeschen() {
    if (!confirm(`Objekt „${o.name}“ mit allen Anlagen, Terminen und Berichten löschen?`)) return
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
              <>Noch keine Objektleitung.{!nurLesen && <> <Link to={baueAdresse(kontext.einheit.pfad, 'objekte', 'objektleitungen')}>Zuweisen</Link></>}</>
            )}
          </p>
        </div>
        <div className="zeile">
          <Link className="btn" to={adresse('termine', 'vorschau')}>Termine</Link>
          <Link className="btn" to={adresse('nachunternehmer', 'wer-macht-was')}>Firmen</Link>
          <Link className="btn btn--primaer" to={adresse('berichte', 'rueckblick')}>Bericht erstellen</Link>
        </div>
      </div>

      {o.anlagen === 0 ? (
        <section className="karte"><div className="leer">Für dieses Objekt ist noch kein Leistungsverzeichnis eingelesen. Das macht die Objektleitung unter Anlagen › LV einlesen.</div></section>
      ) : (
        <>
          <div className="raster raster--4">
            <Kennzahl titel={BEGRIFFE.nachweisquote.name} wert={o.quote ?? '–'} einheit={o.quote === null ? '' : '%'} farbe={quoteFarbe(o.quote, ziele)} hinweis={`Ziel ${ziele.zielQuote} %`} info={BEGRIFFE.nachweisquote.erklaerung} />
            <Kennzahl titel={BEGRIFFE.ueberfaellig.name} wert={o.ueberfaellig} farbe={o.ueberfaellig ? 'rot' : 'gruen'} hinweis={`davon ${mehrzahl(o.svUeberfaellig, 'SV-Prüfung', 'SV-Prüfungen')}`} to={adresse('termine', 'ueberfaellig')} />
            <Kennzahl titel={BEGRIFFE.vergabeGesichert.name} wert={o.vergabe.prozent ?? '–'} einheit={o.vergabe.prozent === null ? '' : '%'} hinweis={`${o.vergabe.gesichert} von ${o.vergabe.gesamt} Terminen der nächsten 6 Monate`} info={BEGRIFFE.vergabeGesichert.erklaerung} to={adresse('termine', 'beauftragung-offen')} />
            <Kennzahl titel="Offene Mängel" wert={o.maengelOffen} farbe={o.sicherheitsmaengel ? 'gelb' : undefined} hinweis={`davon ${o.sicherheitsmaengel} erheblich und nicht behoben`} to={adresse('maengel', 'nach-objekt')} />
          </div>

          <section className="karte">
            <h2>{nurLesen ? 'Das liegt bei der Bereichsleitung' : 'Das braucht Ihre Aufmerksamkeit'}</h2>
            <Fallliste faelle={faelleFuerSicht} ohneObjekt nurLesen={nurLesen} onGeaendert={kontext.aktualisieren} />
          </section>

          <div className="raster raster--2">
            <section className="karte">
              <h2>Nachweisquote, letzte 12 Monate</h2>
              <Quotenverlauf reihen={daten.verlauf} ziel={ziele.zielQuote} />
            </section>
            <section className="karte">
              <h2>Nach Gewerk</h2>
              <div className="tabelle-wrapper">
                <table>
                  <thead><tr><th>Gewerk</th><th className="zahlspalte">Überfällig</th><th className="zahlspalte">Steht an</th><th className="zahlspalte">nicht beauftragt</th></tr></thead>
                  <tbody>
                    {gewerke.map((g) => (
                      <tr key={g.gewerk}>
                        <td>{g.gewerk}<div className="leise">{g.firmen.join(', ') || 'noch niemand beauftragt'}</div></td>
                        <td className={`zahlspalte ${g.ueberfaellig ? 'text-rot' : ''}`}>{g.ueberfaellig}</td>
                        <td className="zahlspalte">{g.anstehend}</td>
                        <td className={`zahlspalte ${g.nichtBeauftragt ? 'text-gelb' : ''}`}>{g.nichtBeauftragt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="leise">„Steht an“ und „nicht beauftragt“ zählen die nächsten 6 Monate.</p>
            </section>
          </div>
        </>
      )}
      {!nurLesen && <div><button className="btn btn--klein btn--gefahr" onClick={loeschen}>Objekt löschen</button></div>}
    </div>
  )
}
