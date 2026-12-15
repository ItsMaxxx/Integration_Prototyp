import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, datum } from '../api'
import { fehlendeAngaben } from '../begriffe'
import UploadZone from '../components/UploadZone'
import './Portal.css'

const FORMATE = '.pdf,.txt,.png,.jpg,.jpeg'

// Upload-Seite für Betriebe: Anmeldung mit dem Zugangscode der eigenen Firma, kein Einblick in Fristen oder andere
// Berichte. Der Code bleibt nur in dieser Seite (nicht im Browser gespeichert) und geht mit jedem Upload mit.
// Nach dem Upload je Datei eine Eingangsnummer und der Check der Pflichtangaben; Fehlendes lässt sich nachreichen.
export default function Portal() {
  const { token } = useParams()
  const [objekt, setObjekt] = useState(undefined)
  const [zugang, setZugang] = useState(null) // { code, firma }
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState('')
  const [ergebnisse, setErgebnisse] = useState(null)

  useEffect(() => {
    api(`/api/portal/${token}`).then((d) => setObjekt(d.success ? d.objekt : null))
  }, [token])

  async function hochladen(dateien) {
    setLaedt(true)
    setFehler('')
    const form = new FormData()
    dateien.forEach((d) => form.append('dateien', d))
    const antwort = await api(`/api/portal/${token}/upload`, { method: 'POST', form, headers: { 'X-Zugangscode': zugang.code } })
    setLaedt(false)
    if (antwort._status === 403) setZugang(null)
    if (antwort.ergebnisse) setErgebnisse(antwort.ergebnisse)
    else setFehler(antwort.message)
  }

  if (objekt === undefined) return <div className="laden">Lade …</div>

  return (
    <div className="portal">
      <div className="karte portal__box">
        <div className="portal__logo"><span className="portal__haken">✓</span> PROOFM · Upload für Betriebe</div>
        {objekt === null ? (
          <div className="meldung meldung--fehler">Dieser Upload-Link ist ungültig oder abgelaufen.</div>
        ) : !zugang ? (
          <Anmeldung token={token} objekt={objekt} fehler={fehler} onAngemeldet={(z) => { setFehler(''); setZugang(z) }} />
        ) : (
          <>
            <div>
              <h1>{ergebnisse ? 'Danke, wir haben Ihren Upload erhalten' : 'Prüfbericht hochladen'}</h1>
              <p className="untertitel">{objekt.name}{objekt.adresse ? `, ${objekt.adresse}` : ''}</p>
            </div>
            {ergebnisse ? (
              <>
                {ergebnisse.map((e, i) => <Eingang key={e.eingangsnummer || i} ergebnis={e} token={token} code={zugang.code} />)}
                <p className="leise">Bitte notieren Sie die Eingangsnummer und nennen Sie sie bei Rückfragen.</p>
                <div className="zeile">
                  <button className="btn" onClick={() => setErgebnisse(null)}>Weiteren Bericht hochladen</button>
                </div>
              </>
            ) : (
              <>
                <p>Laden Sie hier Ihre Wartungs- und Prüfberichte für dieses Objekt hoch. Die Zuordnung zum Termin übernimmt PROOFM.</p>
                <p className="zeile">
                  <span>Angemeldet als <strong>{zugang.firma}</strong></span>
                  <button type="button" className="btn btn--klein" onClick={() => { setZugang(null); setErgebnisse(null) }}>Abmelden</button>
                </p>
                {fehler && <div className="meldung meldung--fehler" role="alert">{fehler}</div>}
                <UploadZone
                  mehrere
                  accept={FORMATE}
                  deaktiviert={laedt}
                  text={laedt ? 'Wird übermittelt und gelesen …' : undefined}
                  hinweis="PDF oder Foto, bis 20 MB je Datei"
                  onDateien={hochladen}
                />
                <p className="leise">PROOFM prüft, ob Prüfer, Prüfdatum und Unterschrift im Bericht stehen, bei Messungen auch das Messgerät mit Kalibrierung.</p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const ANGABEN = [['pruefer', 'Prüfer'], ['datum', 'Prüfdatum'], ['unterschrift', 'Unterschrift'], ['messgeraet', 'Messgerät und Kalibrierung']]

// Anmeldung mit dem Zugangscode, den die Objektleitung der Firma gegeben hat
function Anmeldung({ token, objekt, fehler, onAngemeldet }) {
  const [code, setCode] = useState('')
  const [meldung, setMeldung] = useState(fehler)
  const [laeuft, setLaeuft] = useState(false)
  async function anmelden(e) {
    e.preventDefault()
    setLaeuft(true)
    const antwort = await api(`/api/portal/${token}/anmelden`, { method: 'POST', body: { code } })
    setLaeuft(false)
    if (antwort.success) onAngemeldet({ code, firma: antwort.firma })
    else setMeldung(antwort.message)
  }
  return (
    <>
      <div>
        <h1>Prüfbericht hochladen</h1>
        <p className="untertitel">{objekt.name}{objekt.adresse ? `, ${objekt.adresse}` : ''}</p>
      </div>
      <form className="portal__anmeldung" onSubmit={anmelden}>
        <p>Bitte melden Sie sich mit dem Zugangscode Ihrer Firma an. Den Code erhalten Sie von der Objektleitung; er gilt nur für dieses Objekt. Groß- und Kleinschreibung und Sonderzeichen zählen.</p>
        <label>
          Zugangscode
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="12 Zeichen, z. B. aB3#kP9!mQ2x" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        </label>
        {meldung && <div className="meldung meldung--fehler" role="alert">{meldung}</div>}
        <button className="btn btn--primaer" disabled={laeuft || !code.trim()}>{laeuft ? 'Wird geprüft …' : 'Anmelden'}</button>
      </form>
    </>
  )
}

function Eingang({ ergebnis, token, code }) {
  const [angaben, setAngaben] = useState(ergebnis.pflichtangaben)
  const [status, setStatus] = useState(null)
  const eingabe = useRef(null)

  if (!ergebnis.success) return <div className="meldung meldung--fehler">{ergebnis.dateiname}: {ergebnis.message}</div>

  async function nachreichen(e) {
    const datei = e.target.files[0]
    e.target.value = ''
    if (!datei) return
    setStatus({ laedt: true })
    const form = new FormData()
    form.append('datei', datei)
    const antwort = await api(`/api/portal/${token}/nachreichen/${ergebnis.eingangsnummer}`, { method: 'POST', form, headers: { 'X-Zugangscode': code } })
    if (antwort.success) setAngaben(antwort.pflichtangaben)
    setStatus(antwort.success ? { text: `✓ ${datei.name} ist angehängt.` } : { fehler: true, text: antwort.message })
  }

  const fehlend = fehlendeAngaben(angaben)
  return (
    <section className="eingangsbeleg">
      <dl>
        <dt>Eingangsnummer</dt><dd><strong>{ergebnis.eingangsnummer}</strong></dd>
        <dt>Datei</dt><dd>{ergebnis.dateiname}</dd>
        <dt>Eingegangen</dt><dd>{datum(ergebnis.eingegangenAm)}</dd>
      </dl>
      {fehlend === null ? (
        <p className="leise">Der Text dieser Datei ist nicht lesbar, z. B. bei einem Foto. Die Objektleitung prüft die Pflichtangaben von Hand.</p>
      ) : (
        <>
          <ul className="eingangsbeleg__angaben">
            {ANGABEN.filter(([k]) => k !== 'messgeraet' || angaben.messgeraet.erforderlich).map(([k, name]) => (
              <li key={k} className={angaben[k].ok ? '' : 'eingangsbeleg__fehlt'}>
                <span aria-hidden="true">{angaben[k].ok ? '✓' : '!'}</span> {name}
                <span>{angaben[k].ok ? (k === 'datum' ? datum(angaben[k].wert) : angaben[k].wert) : 'nicht gefunden'}</span>
              </li>
            ))}
          </ul>
          {fehlend.length > 0 && (
            <div className="banner banner--gelb">
              <span>
                <strong>Bitte prüfen: {fehlend.join(', ')} nicht gefunden.</strong> Ihr Bericht ist eingegangen. Fehlt die Angabe wirklich, reichen Sie die
                vollständige oder unterschriebene Seite hier nach, jetzt oder später mit der Eingangsnummer bei der Objektleitung.
              </span>
              <button className="btn btn--primaer" disabled={status?.laedt} onClick={() => eingabe.current?.click()}>{status?.laedt ? 'Wird übermittelt …' : 'Seite nachreichen'}</button>
              <input ref={eingabe} type="file" hidden accept={FORMATE} onChange={nachreichen} />
            </div>
          )}
        </>
      )}
      {status?.text && <div className={`meldung ${status.fehler ? 'meldung--fehler' : 'meldung--erfolg'}`} role="status">{status.text}</div>}
    </section>
  )
}
