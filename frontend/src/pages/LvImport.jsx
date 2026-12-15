import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api, datum, zyklusText } from '../api'
import { baueAdresse } from '../lib/adresse'
import { ART, BEGRIFFE } from '../begriffe'
import UploadZone from '../components/UploadZone'
import InfoTipp from '../components/InfoTipp'
import './LvImport.css'

const ZYKLEN = [1, 2, 3, 6, 12, 24, 36, 48, 60]
const SCHRITTE = ['Datei hochladen', 'Anlagen prüfen', 'Jahresplan erzeugen']
const schluessel = (name) => String(name || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9äöüß]+/g, ' ').trim()

// Der Entwurf überlebt den Wechsel zwischen den Schritten (die Schritte stehen in der Adresse), aber kein Neuladen
let entwurfSpeicher = null

// LV-Assistent: 1. Datei hochladen → 2. Anlagen prüfen (Entwurf) → 3. übernehmen, Jahresplan steht
export default function LvImport({ kontext }) {
  const navigate = useNavigate()
  const objekt = kontext.objekte.find((o) => o.id === kontext.objekt.id)
  const schritt = Number((kontext.kennung || 'schritt-1').slice(-1))
  const [entwurf, setEntwurfState] = useState(() => (entwurfSpeicher?.objektId === kontext.objekt.id ? entwurfSpeicher : null))
  const [nachunternehmer, setNachunternehmer] = useState([])
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState('')
  const adresse = (n) => baueAdresse(kontext.basis, 'anlagen', 'lv-import', n === 1 ? null : `schritt-${n}`)
  const setEntwurf = (e) => { entwurfSpeicher = e; setEntwurfState(e) }

  useEffect(() => { api('/api/nachunternehmer').then((d) => setNachunternehmer(d.nachunternehmer || [])) }, [])

  if (schritt === 2 && !entwurf?.positionen) return <Navigate to={adresse(1)} replace />
  if (schritt === 3 && !entwurf?.ergebnis) return <Navigate to={adresse(entwurf?.positionen ? 2 : 1)} replace />

  async function hochladen([datei]) {
    setFehler('')
    setLaedt(true)
    const form = new FormData()
    form.append('datei', datei)
    const antwort = await api(`/api/objekte/${kontext.objekt.id}/lv`, { method: 'POST', form })
    setLaedt(false)
    if (!antwort.success) return setFehler(antwort.message)
    // Vorschlag des Backends: Positionen mit gleichem Anlagennamen bilden eine Anlage
    const gruppen = antwort.anlagen.map((g, i) => ({ id: `g${i}`, name: g.bezeichnung }))
    const gruppeVon = {}
    antwort.anlagen.forEach((g, i) => g.positionen.forEach((p) => (gruppeVon[p] = `g${i}`)))
    setEntwurf({
      objektId: kontext.objekt.id,
      dateiname: datei.name,
      lvDokumentId: antwort.lvDokumentId,
      methode: antwort.methode,
      gruppen,
      zusammengefasst: antwort.anlagen.filter((g) => g.positionen.length > 1).map((g) => ({ name: g.bezeichnung, pos: g.positionen.map((i) => antwort.positionen[i].posNr).filter(Boolean) })),
      positionen: antwort.positionen.map((p, i) => ({ ...p, _id: i, gruppe: gruppeVon[i] || `g-neu${i}`, uebernehmen: true })),
    })
    navigate(adresse(2))
  }

  async function uebernehmen() {
    setLaedt(true)
    setFehler('')
    const { gruppen, positionen } = entwurf
    // Gleichnamige Anlagen getrennt halten: nur dann eine Gruppenkennung mitschicken
    const namen = gruppen.map((g) => schluessel(g.name))
    const auswahl = positionen
      .filter((p) => p.uebernehmen)
      .map(({ _id, uebernehmen: _, gruppe, ...p }) => {
        const g = gruppen.find((x) => x.id === gruppe)
        const doppelt = namen.filter((n) => n === schluessel(g.name)).length > 1
        return { ...p, anlage: g.name, anlageGruppe: doppelt ? g.id : undefined, preis: p.preis === '' || p.preis === null ? null : Number(p.preis) }
      })
    const antwort = await api(`/api/objekte/${kontext.objekt.id}/lv/${entwurf.lvDokumentId}/uebernehmen`, { method: 'POST', body: { positionen: auswahl } })
    setLaedt(false)
    if (!antwort.success) return setFehler(antwort.message)
    setEntwurf({ ...entwurf, positionen: null, ergebnis: antwort.message })
    kontext.aktualisieren()
    navigate(adresse(3))
  }

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Leistungsverzeichnis einlesen</h1>
          <p className="untertitel">PDF, Excel (XLSX) oder CSV. {kontext.session.kiAktiv ? 'Gelesen wird mit KI und festen Regeln.' : 'Gelesen wird mit festen Regeln.'}</p>
        </div>
      </div>

      <ol className="schritte" aria-label="Schritte">
        {SCHRITTE.map((text, i) => (
          <li key={text} className={`schritt ${schritt === i + 1 ? 'schritt--aktiv' : ''} ${schritt > i + 1 ? 'schritt--fertig' : ''}`} aria-current={schritt === i + 1 ? 'step' : undefined}>
            <span className="schritt__nr">{schritt > i + 1 ? '✓' : i + 1}</span> {text}
          </li>
        ))}
      </ol>

      {fehler && <div className="meldung meldung--fehler">{fehler}</div>}

      {schritt === 1 && (
        <section className="karte">
          <UploadZone
            accept=".pdf,.xlsx,.csv,.txt"
            deaktiviert={laedt}
            text={laedt ? 'LV wird gelesen …' : 'oder hierher ziehen'}
            hinweis="Tabellen brauchen Spalten wie Pos., Anlage, Leistung, Norm, Zyklus, Preis. Beispiele liegen im Ordner BeispielProtokolle."
            onDateien={hochladen}
          />
        </section>
      )}

      {schritt === 2 && (
        <Vorschau entwurf={entwurf} setEntwurf={setEntwurf} objekt={objekt} nachunternehmer={nachunternehmer} laedt={laedt} onUebernehmen={uebernehmen} onVerwerfen={() => { setEntwurf(null); navigate(adresse(1)) }} />
      )}

      {schritt === 3 && (
        <section className="karte">
          <div className="banner banner--gruen" role="status">
            <span className="ergebnis__symbol">✓</span>
            <span><strong>Gespeichert. Der Jahresplan steht.</strong><br />{entwurf.ergebnis}</span>
          </div>
          <div className="zeile" style={{ marginTop: '1rem' }}>
            <Link className="btn btn--primaer" to={baueAdresse(kontext.basis, 'anlagen', 'liste')} onClick={() => setEntwurf(null)}>Zu den Anlagen</Link>
            <Link className="btn" to={baueAdresse(kontext.basis, 'termine', 'vorschau', null, { monate: 12 })} onClick={() => setEntwurf(null)}>Termine ansehen</Link>
            <Link className="btn" to={baueAdresse(kontext.basis, 'anlagen', 'vergabe')} onClick={() => setEntwurf(null)}>Leistungen vergeben</Link>
          </div>
        </section>
      )}
    </div>
  )
}

function Vorschau({ entwurf, setEntwurf, objekt, nachunternehmer, laedt, onUebernehmen, onVerwerfen }) {
  const { gruppen, positionen } = entwurf
  const aendern = (id, feld, wert) => setEntwurf({ ...entwurf, positionen: positionen.map((p) => (p._id === id ? { ...p, [feld]: wert } : p)) })
  const gruppeUmbenennen = (id, name) => setEntwurf({ ...entwurf, gruppen: gruppen.map((g) => (g.id === id ? { ...g, name } : g)) })
  function verschieben(p, ziel) {
    if (ziel !== 'neu') return aendern(p._id, 'gruppe', ziel)
    const id = `g-eigen${p._id}`
    setEntwurf({ ...entwurf, gruppen: [...gruppen, { id, name: p.anlage }], positionen: positionen.map((x) => (x._id === p._id ? { ...x, gruppe: id } : x)) })
  }

  const belegte = gruppen.filter((g) => positionen.some((p) => p.gruppe === g.id && p.uebernehmen))
  const anzahl = positionen.filter((p) => p.uebernehmen).length
  const sv = positionen.filter((p) => p.uebernehmen && p.art === 'sv_pruefung').length
  const unsicher = positionen.filter((p) => !p.zyklusErkannt).length

  return (
    <section className="karte lv-vorschau">
      <div className="banner banner--gelb" role="status">
        <span>✎</span>
        <span>
          <strong>Entwurf, noch nicht gespeichert.</strong> Erst mit „Übernehmen“ legt PROOFM die Anlagen an und erzeugt den Jahresplan.
          Aus {entwurf.dateiname} wurden {positionen.length} Positionen gelesen ({entwurf.methode === 'claude' ? 'mit KI' : 'regelbasiert'}).
        </span>
      </div>
      {entwurf.zusammengefasst.map((z) => (
        <div key={z.name} className="meldung meldung--info">
          Vorschlag: {z.pos.length ? `Pos. ${z.pos.join(' und ')}` : 'Mehrere Positionen'} betreffen dieselbe Anlage „{z.name}“. PROOFM fasst sie zusammen,
          jede Pflicht behält ihren eigenen Turnus. Über die Spalte „Anlage“ lässt sich das trennen.
        </div>
      ))}
      {unsicher > 0 && <div className="meldung meldung--info">Bei {unsicher} Position(en) wurde kein Turnus erkannt; „jährlich“ ist vorbelegt (gelb markiert).</div>}

      <div className="tabelle-wrapper">
        <table className="lv-tabelle">
          <thead>
            <tr>
              <th></th>
              <th>Pos.</th>
              <th>Pflicht <InfoTipp text={BEGRIFFE.svPruefung.erklaerung} /></th>
              <th>Leistung</th>
              <th>Turnus</th>
              <th>Vergabe <InfoTipp text={BEGRIFFE.vergabe.erklaerung} /></th>
              <th>Anlage</th>
            </tr>
          </thead>
          <tbody>
            {gruppen.filter((g) => positionen.some((p) => p.gruppe === g.id)).map((g) => [
              <tr key={g.id} className="lv-tabelle__anlage">
                <td colSpan={7}>
                  <input value={g.name} onChange={(e) => gruppeUmbenennen(g.id, e.target.value)} aria-label="Name der Anlage" />
                  <span className="leise"> {positionen.filter((p) => p.gruppe === g.id).length} Pflicht(en)</span>
                </td>
              </tr>,
              ...positionen.filter((p) => p.gruppe === g.id).map((p) => (
                <tr key={p._id} className={p.uebernehmen ? '' : 'lv-tabelle__aus'}>
                  <td><input type="checkbox" checked={p.uebernehmen} onChange={(e) => aendern(p._id, 'uebernehmen', e.target.checked)} aria-label="Position übernehmen" /></td>
                  <td><input value={p.posNr || ''} onChange={(e) => aendern(p._id, 'posNr', e.target.value)} className="lv-tabelle__schmal" aria-label="Positionsnummer" /></td>
                  <td>
                    <select value={p.art} onChange={(e) => aendern(p._id, 'art', e.target.value)} aria-label="Art der Pflicht">
                      {Object.entries(ART).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select>
                  </td>
                  <td><input value={p.leistung || ''} onChange={(e) => aendern(p._id, 'leistung', e.target.value)} aria-label="Leistung" /></td>
                  <td>
                    <select
                      className={p.zyklusErkannt ? '' : 'lv-tabelle__unsicher'}
                      value={p.zyklusMonate}
                      onChange={(e) => setEntwurf({ ...entwurf, positionen: positionen.map((x) => (x._id === p._id ? { ...x, zyklusMonate: Number(e.target.value), zyklusErkannt: true } : x)) })}
                      aria-label="Turnus"
                    >
                      {[...new Set([...ZYKLEN, p.zyklusMonate])].sort((a, b) => a - b).map((z) => <option key={z} value={z}>{zyklusText(z)}</option>)}
                    </select>
                  </td>
                  <td>
                    <select value={p.verantwortung} onChange={(e) => aendern(p._id, 'verantwortung', e.target.value)} aria-label="Vergabe">
                      <option value="intern">intern</option>
                      <option value="extern">extern</option>
                    </select>
                    {p.verantwortung === 'extern' && (
                      <select value={p.nachunternehmerId || ''} onChange={(e) => aendern(p._id, 'nachunternehmerId', Number(e.target.value) || null)} aria-label="Nachunternehmer">
                        <option value="">– Firma –</option>
                        {nachunternehmer.map((n) => <option key={n.id} value={n.id}>{n.firma}</option>)}
                      </select>
                    )}
                  </td>
                  <td>
                    <select value={p.gruppe} onChange={(e) => verschieben(p, e.target.value)} aria-label="Zu welcher Anlage gehört die Pflicht?">
                      {gruppen.filter((x) => positionen.some((y) => y.gruppe === x.id) || x.id === p.gruppe).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      <option value="neu">eigene Anlage …</option>
                    </select>
                  </td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>

      <p>
        <strong>{belegte.length} Anlagen, {anzahl} Pflichten, davon {sv} SV-Prüfungen.</strong>{' '}
        <span className="leise">Termine für 24 Monate ab {datum(objekt?.plan_start)}; liegt eine Frist dahinter, wird sie trotzdem angelegt.</span>
      </p>
      <div className="zeile lv-import__fuss">
        <button className="btn btn--primaer btn--gross" onClick={onUebernehmen} disabled={laedt || anzahl === 0}>
          Übernehmen und Jahresplan erzeugen
        </button>
        <button className="btn" onClick={onVerwerfen}>Verwerfen</button>
      </div>
    </section>
  )
}
