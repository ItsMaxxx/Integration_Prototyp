import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { mehrzahl } from '../components/Leitung'
import { ART, BEGRIFFE, passtText } from '../begriffe'
import UploadZone from '../components/UploadZone'
import ProtokollTabelle from '../components/ProtokollTabelle'
import PortalZugaenge from '../components/PortalZugaenge'
import Prueffaelle from './Prueffaelle'
import { UploadLink } from './Uebersicht'
import './Nachweise.css'

// Nachweise: Eingang, Prüffälle, alle Berichte, Upload-Seite für Betriebe
export default function Nachweise({ kontext }) {
  if (kontext.unterseite === 'prueffaelle') return <Prueffaelle kontext={kontext} />
  if (kontext.unterseite === 'protokolle') {
    return <AlleBerichte kontext={kontext} />
  }
  if (kontext.unterseite === 'upload-seite') {
    const objekte = kontext.objekt ? kontext.objekte.filter((o) => o.id === kontext.objekt.id) : kontext.objekte
    return (
      <div className="seite">
        <div className="seite__kopf">
          <div>
            <h1>{BEGRIFFE.uploadSeite.name}</h1>
            <p className="untertitel">Je Objekt ein Link, dazu je Firma ein eigener Zugangscode. Berichte mit gültigem Code laufen in die Zuordnung; die Herkunft steht am Bericht.</p>
          </div>
        </div>
        {objekte.map((o) => (
          <section key={o.id} className="karte">
            <h2>{o.name}</h2>
            <UploadLink objekt={o} />
            <PortalZugaenge objekt={o} bearbeiten={kontext.session.user?.rolle === 'objektleitung'} />
          </section>
        ))}
      </div>
    )
  }
  return <Eingang kontext={kontext} />
}

// Zählsatz: Berichte nach Art der Zuordnung
function berichtZaehlsatz(liste) {
  const n = (z) => liste.filter((p) => p.zuordnung === z).length
  const offen = n('offen') ? `, ${n('offen')} noch ohne Zuordnung` : ''
  return `${mehrzahl(liste.length, 'Bericht', 'Berichte')}: ${n('auto')} automatisch zugeordnet, ${n('manuell')} von Hand zugeordnet, ${n('pruefen')} zu prüfen${offen}.`
}

function AlleBerichte({ kontext }) {
  const [protokolle, setProtokolle] = useState(null)
  const laden = () => api(mitSicht('/api/protokolle', { sicht: kontext.sicht })).then((d) => setProtokolle(d.protokolle || []))
  useEffect(() => { laden() }, [kontext.sicht])
  const geaendert = () => {
    laden()
    kontext.aktualisieren()
  }
  return (
    <div className="seite">
      <div className="seite__kopf"><div><h1>Alle Berichte</h1><p className="untertitel">Alle eingegangenen Berichte, der neueste zuerst.</p></div></div>
      <section className="karte">
        {protokolle?.length > 0 && <p className="leise">{berichtZaehlsatz(protokolle)}</p>}
        <ProtokollTabelle sicht={kontext.sicht} objektId={kontext.objekt?.id} basis={kontext.basis} onAenderung={geaendert} />
      </section>
    </div>
  )
}

function Eingang({ kontext }) {
  const [suche, setSuche] = useSearchParams()
  const [laeuft, setLaeuft] = useState(null)
  const [ergebnisse, setErgebnisse] = useState([])
  const [signal, setSignal] = useState(0)
  const objekte = kontext.objekte
  const objekt = kontext.objekt ? objekte.find((o) => o.id === kontext.objekt.id) : objekte.find((o) => o.slug === suche.get('objekt')) || objekte[0]

  async function hochladen(dateien) {
    setErgebnisse([])
    setLaeuft(dateien.map((d) => d.name).join(', '))
    const form = new FormData()
    dateien.forEach((d) => form.append('dateien', d))
    const antwort = await api(`/api/objekte/${objekt.id}/protokolle`, { method: 'POST', form })
    setLaeuft(null)
    setErgebnisse(antwort.ergebnisse || [{ success: false, message: antwort.message }])
    setSignal((s) => s + 1)
    kontext.aktualisieren()
  }

  async function falsch(protokoll) {
    await api(`/api/protokolle/${protokoll.id}/aufheben`, { method: 'POST' })
    kontext.aktualisieren()
    setErgebnisse((liste) => liste.map((e) => (e.protokoll?.id === protokoll.id ? { ...e, protokoll: { ...e.protokoll, zuordnung: 'pruefen' } } : e)))
    setSignal((s) => s + 1)
  }

  if (!objekt) return <div className="seite"><div className="leer">Noch kein Objekt angelegt.</div></div>

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>Protokoll hochladen</h1>
          <p className="untertitel">PROOFM liest den Bericht und hakt den passenden Termin ab. Unsichere Fälle landen bei den Prüffällen.</p>
        </div>
      </div>

      <section className="karte">
        {!kontext.objekt && (
          <label className="eingang__objekt">
            Objekt
            <select
              value={objekt.slug}
              onChange={(e) => {
                const neu = new URLSearchParams(suche)
                neu.set('objekt', e.target.value)
                setSuche(neu, { replace: true })
              }}
            >
              {objekte.map((o) => <option key={o.id} value={o.slug}>{o.name}</option>)}
            </select>
          </label>
        )}
        {laeuft ? (
          <div className="eingang__laeuft" role="status">
            <strong>{laeuft} wird gelesen …</strong>
            <div className="leise">Text erkennen, Anlage suchen, Termin zuordnen</div>
          </div>
        ) : ergebnisse.length === 0 ? (
          <UploadZone mehrere accept=".pdf,.txt,.png,.jpg,.jpeg" hinweis="PDF, Foto oder Scan · mehrere Dateien möglich" onDateien={hochladen} />
        ) : (
          <div className="eingang__ergebnisse">
            {ergebnisse.map((e, i) => (
              <Ergebniskarte key={i} ergebnis={e} kontext={kontext} objekt={objekt} onFalsch={falsch} />
            ))}
            <div className="zeile">
              <button className="btn btn--primaer" onClick={() => setErgebnisse([])}>Nächstes Protokoll</button>
            </div>
          </div>
        )}
      </section>

      <section className="karte">
        <h2>Zuletzt eingegangen</h2>
        <ProtokollTabelle sicht={kontext.sicht} objektId={kontext.objekt?.id} basis={kontext.basis} grenze={8} neuLadenSignal={signal} onAenderung={kontext.aktualisieren} />
        <Link to={baueAdresse(kontext.basis, 'nachweise', 'protokolle')}>Alle Berichte</Link>
      </section>
    </div>
  )
}

// Ergebnis eines Uploads: grün mit allen erkannten Merkmalen oder „bitte prüfen“ mit dem Weg zum Prüffall
function Ergebniskarte({ ergebnis, kontext, objekt, onFalsch }) {
  if (!ergebnis.success) return <div className="meldung meldung--fehler">{ergebnis.message}</div>
  const p = ergebnis.protokoll
  const gruende = p.vorschlaege[0]?.gruende || []
  const merkmal = (m) => gruende.find((g) => g.merkmal === m)
  const zugeordnet = p.zuordnung === 'auto' || p.zuordnung === 'manuell'

  if (!zugeordnet) {
    return (
      <div className="ergebnis ergebnis--pruefen">
        <div className="ergebnis__kopf"><span className="ergebnis__symbol">?</span><strong>Bitte prüfen: {p.dateiname}</strong></div>
        <p>
          {p.vorschlaege.length
            ? `PROOFM ist sich nicht sicher. Am besten passen: ${p.vorschlaege.slice(0, 2).map((v) => `${v.anlage} (${passtText(v.score)})`).join(' oder ')}.`
            : 'PROOFM hat keine passende Anlage in diesem Objekt gefunden.'}
        </p>
        <Link className="btn btn--primaer" to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle', p.nummer)}>Jetzt prüfen</Link>
      </div>
    )
  }
  return (
    <div className="ergebnis ergebnis--gruen">
      <div className="ergebnis__kopf"><span className="ergebnis__symbol">✓</span><strong>Nachweis erbracht: Ampel ist jetzt grün</strong></div>
      <p>{[p.anlage, ART[p.art], `Frist ${datum(p.faellig_am)}`, p.objekt_name].filter(Boolean).join(' · ')}</p>
      <dl className="ergebnis__fakten">
        <div><dt>Equipment-Nr.</dt><dd>{merkmal('equipment') ? merkmal('equipment').text.replace(/^Equipment-Nr\. | steht im Bericht$/g, '') : 'nicht im Bericht'}</dd></div>
        <div><dt>LV-Position</dt><dd>{merkmal('position') ? `Pos. ${p.pos_nr}` : 'nicht im Bericht'}</dd></div>
        <div><dt>Durchgeführt am</dt><dd>{datum(p.durchfuehrung_am)}</dd></div>
        <div><dt>Mängel</dt><dd>{ergebnis.maengel?.length ? <Link to={baueAdresse(kontext.basis, 'maengel', 'offen')}>{ergebnis.maengel.length} als Folgeaufgabe angelegt</Link> : 'keine'}</dd></div>
      </dl>
      <div className="zeile">
        <Link className="btn" to={`${objekt.pfad}/anlagen/${p.anlage_slug}`}>Zur Anlage</Link>
        <button className="btn btn--gefahr" onClick={() => onFalsch(p)}>Zuordnung ist falsch</button>
      </div>
    </div>
  )
}
