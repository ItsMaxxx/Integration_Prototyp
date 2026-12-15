import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, datum, zyklusText } from '../api'
import { baueAdresse } from '../lib/adresse'
import { ART, BEGRIFFE, mangelStatusText, vergabeText } from '../begriffe'
import Ampel from '../components/Ampel'
import InfoTipp from '../components/InfoTipp'
import { Segmente } from './Uebersicht'

const FELDER = [
  ['equipment_nr', 'Equipment-Nr.'],
  ['hersteller', 'Hersteller'],
  ['baujahr', 'Baujahr'],
  ['standort', 'Standort'],
  ['gewerk', 'Gewerk'],
  ['pruforganisation', 'Prüforganisation'],
  ['ansprechpartner', 'Ansprechpartner'],
]

// Anlagenseite: Stammdaten, Leistungen (Wartung, SV-Prüfung) mit eigener Vorwarnzeit, Nachweise und Mängel
export default function Anlage({ kontext }) {
  const [anlage, setAnlage] = useState(null)
  const [standard, setStandard] = useState(null)
  const id = kontext.anlage.id

  const laden = () => api(`/api/anlagen/${id}`).then((d) => setAnlage(d.anlage))
  useEffect(() => {
    laden()
    api('/api/einstellungen').then((d) => setStandard(d.einstellungen))
  }, [id])

  if (!anlage || !standard) return <div className="laden">Lade Anlage …</div>
  const arten = [...new Set(anlage.leistungen.map((l) => ART[l.art]))]

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>{anlage.bezeichnung}</h1>
          <p className="untertitel">
            {arten.length > 1 ? `Eine Anlage, ${anlage.leistungen.length} Pflichten: ${arten.join(' und ')}` : `${anlage.leistungen.length} Pflicht: ${arten[0] || '–'}`}
          </p>
        </div>
        <div className="zeile">
          <Link className="btn" to={baueAdresse(kontext.basis, 'berichte', 'anlagenblatt', kontext.anlage.slug)}>Anlagenblatt drucken</Link>
          <Link className="btn btn--primaer" to={baueAdresse(kontext.basis, 'nachweise', 'eingang')}>Protokoll hochladen</Link>
        </div>
      </div>
      <div className="anlage__raster">
        <Stammdaten anlage={anlage} onGespeichert={() => { laden(); kontext.aktualisieren() }} />
        <div className="seite" style={{ padding: 0 }}>
          {anlage.leistungen.map((l) => (
            <Leistung key={l.id} leistung={l} standard={standard} basis={kontext.basis} onGeaendert={laden} />
          ))}
          <Nachweise anlage={anlage} kontext={kontext} />
        </div>
      </div>
    </div>
  )
}

function Stammdaten({ anlage, onGespeichert }) {
  const [form, setForm] = useState(null)
  const [fehler, setFehler] = useState('')

  async function speichern(e) {
    e.preventDefault()
    const antwort = await api(`/api/anlagen/${anlage.id}`, { method: 'PATCH', body: form })
    if (!antwort.success) return setFehler(antwort.message)
    setForm(null)
    setFehler('')
    onGespeichert()
  }

  return (
    <section className="karte">
      <div className="leistung__kopf">
        <h2>Stammdaten</h2>
        {!form && <button className="btn btn--klein" onClick={() => setForm(Object.fromEntries([['bezeichnung', anlage.bezeichnung], ...FELDER.map(([k]) => [k, anlage[k] ?? ''])]))}>Bearbeiten</button>}
      </div>
      {form ? (
        <form onSubmit={speichern} className="leistung">
          {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
          <div className="stammdaten-form">
            <label>Bezeichnung<input value={form.bezeichnung} onChange={(e) => setForm({ ...form, bezeichnung: e.target.value })} required /></label>
            {FELDER.map(([k, name]) => (
              <label key={k}>{name}<input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} inputMode={k === 'baujahr' ? 'numeric' : undefined} /></label>
            ))}
          </div>
          <div className="zeile">
            <button className="btn btn--primaer">Speichern</button>
            <button type="button" className="btn" onClick={() => setForm(null)}>Abbrechen</button>
          </div>
        </form>
      ) : (
        <>
          <dl className="stammdaten">
            {FELDER.map(([k, name]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>{name}</dt>
                <dd style={k === 'equipment_nr' ? { fontWeight: 600 } : undefined}>{anlage[k] || <span className="leise">–</span>}</dd>
              </div>
            ))}
          </dl>
          <p className="leise">{BEGRIFFE.equipmentNr.erklaerung}</p>
        </>
      )}
    </section>
  )
}

function Leistung({ leistung, standard, basis, onGeaendert }) {
  const naechster = leistung.termine.find((t) => t.status === 'offen')
  const eigene = leistung.vorwarnung_tage === null ? null : Math.round(leistung.vorwarnung_tage / 30)
  const persoenlich = leistung.art === 'wartung' && standard.vorwarnungWartungMonate ? standard.vorwarnungWartungMonate : standard.vorwarnungMonate

  async function setze(wert) {
    await api(`/api/positionen/${leistung.id}/vorwarnung`, { method: 'PATCH', body: { monate: wert === 'standard' ? null : Number(wert) } })
    onGeaendert()
  }

  let erklaerung = 'Kein offener Termin.'
  if (naechster) {
    if (naechster.ampel === 'rot') erklaerung = <>Seit {-naechster.rest_tage} Tagen überfällig. Bitte Nachweis anfordern oder <Link to={baueAdresse(basis, 'nachweise', 'eingang')}>hochladen</Link>.</>
    else if (naechster.vergeben) erklaerung = `Vergeben (${vergabeText(naechster)}), deshalb keine Vorwarnung.`
    else if (naechster.ampel === 'gelb') erklaerung = `Gelb seit ${datum(naechster.warn_ab)}. Die Leistung ist noch nicht vergeben, also jetzt beauftragen.`
    else erklaerung = `Wird gelb am ${datum(naechster.warn_ab)}, falls bis dahin niemand beauftragt ist.`
  }

  return (
    <section className={`karte leistung ${leistung.art === 'sv_pruefung' ? 'leistung--sv' : ''}`}>
      <div className="leistung__kopf">
        <h2>{ART[leistung.art]}{leistung.pos_nr ? ` · Pos. ${leistung.pos_nr}` : ''}</h2>
        {naechster && <Ampel farbe={naechster.ampel} titel={naechster.ampel === 'grau' ? `Beauftragen ab ${datum(naechster.warn_ab)}` : undefined} />}
      </div>
      <div>
        {zyklusText(leistung.zyklus_monate)}{leistung.norm ? ` nach ${leistung.norm}` : ''} · {leistung.leistung || ''}
      </div>
      <div className="leise">
        {naechster ? `Nächste Frist ${datum(naechster.faellig_am)}` : ''}
        {leistung.letzte_durchfuehrung_am ? ` · zuletzt durchgeführt ${datum(leistung.letzte_durchfuehrung_am)}` : ''}
        {leistung.art === 'sv_pruefung' && ' · Die nächste Frist rechnet PROOFM ab dem tatsächlichen Prüfdatum.'}
      </div>
      <div className="zeile">
        <Segmente
          titel={<>Vorwarnzeit <InfoTipp text={BEGRIFFE.vorwarnzeit.erklaerung} /></>}
          wert={eigene === null ? 'standard' : String(eigene)}
          optionen={[['standard', `Mein Standard: ${persoenlich} Monate`], ...[1, 3, 6, 9, 12].map((m) => [String(m), `${m} ${m === 1 ? 'Monat' : 'Monate'}`])]}
          onWahl={setze}
        />
      </div>
      <div className="vorwarnung-erklaerung">{erklaerung}</div>
    </section>
  )
}

function Nachweise({ anlage, kontext }) {
  return (
    <section className="karte">
      <h2>Nachweise und Mängel</h2>
      {anlage.nachweise.length === 0 ? (
        <div className="leer">Noch keine Nachweise für diese Anlage.</div>
      ) : (
        <div className="tabelle-wrapper">
          <table>
            <thead><tr><th>Durchgeführt</th><th>Leistung</th><th>Bericht</th><th>Mängel</th></tr></thead>
            <tbody>
              {anlage.nachweise.map((n) => {
                const maengel = anlage.maengel.filter((m) => m.protokoll_id === n.id)
                return (
                  <tr key={n.id}>
                    <td>{datum(n.durchfuehrung_am)}</td>
                    <td>{ART[n.art]}</td>
                    <td><a href={`/api/protokolle/${n.id}/datei`} target="_blank" rel="noreferrer">{n.dateiname}</a></td>
                    <td>
                      {maengel.length === 0 ? (
                        <span className="leise">keine</span>
                      ) : (
                        maengel.map((m) => (
                          <div key={m.id}>
                            <Link to={baueAdresse(kontext.basis, 'maengel', 'alle', m.nummer)}>{m.nummer}</Link> {mangelStatusText(m.status)}
                          </div>
                        ))
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
