import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, datum } from '../api'
import { baueAdresse, mitSicht } from '../lib/adresse'
import { ART, BEGRIFFE, fehlendeAngaben, passtText } from '../begriffe'

// Nachweise › Prüffälle: Berichte, bei denen PROOFM sich nicht sicher ist. Jeder Fall hat eine eigene Adresse (…/prueffaelle/PR-2026-0184).
export default function Prueffaelle({ kontext }) {
  const navigate = useNavigate()
  const [faelle, setFaelle] = useState(null)
  const [signal, setSignal] = useState(0)

  useEffect(() => {
    api(mitSicht('/api/protokolle?zuordnung=pruefen', kontext)).then((d) => setFaelle(d.protokolle || []))
  }, [kontext.sicht, signal])

  if (!faelle) return <div className="laden">Lade Prüffälle …</div>
  const kennung = kontext.kennung || faelle[0]?.nummer
  const adresse = (nummer) => baueAdresse(kontext.basis, 'nachweise', 'prueffaelle', nummer)

  return (
    <div className="seite">
      <div className="seite__kopf">
        <div>
          <h1>{BEGRIFFE.prueffaelle.name}</h1>
          <p className="untertitel">Hier ist PROOFM sich nicht sicher. Sie entscheiden, welcher Termin mit dem Bericht nachgewiesen ist.</p>
        </div>
      </div>
      {faelle.length === 0 && !kontext.kennung ? (
        <section className="karte"><div className="leer">✓ Keine offenen Prüffälle. Alle Berichte sind zugeordnet.</div></section>
      ) : (
        <div className="prueffaelle">
          <nav className="prueffaelle__liste" aria-label="Offene Prüffälle">
            {faelle.map((f) => (
              <Link key={f.id} to={adresse(f.nummer)} className={`prueffall-eintrag ${f.nummer === kennung ? 'prueffall-eintrag--aktiv' : ''}`}>
                <strong>{f.dateiname}</strong>
                <span className="leise">
                  {f.vorschlaege.length >= 2 ? `${f.vorschlaege[0].anlage} oder ${f.vorschlaege[1].anlage}?` : f.vorschlaege.length ? `${f.vorschlaege[0].anlage}?` : 'keine passende Anlage'}
                </span>
                <span className="leise">{kontext.objekt ? '' : `${f.objekt_name} · `}eingegangen {datum(f.eingegangen_am)}</span>
              </Link>
            ))}
          </nav>
          {kennung && (
            <Fall
              key={kennung}
              kennung={kennung}
              kontext={kontext}
              onEntschieden={(naechster) => {
                setSignal((s) => s + 1)
                kontext.aktualisieren()
                if (naechster) navigate(adresse(naechster))
              }}
              naechster={faelle.find((f) => f.nummer !== kennung)?.nummer}
            />
          )}
        </div>
      )}
    </div>
  )
}

function Fall({ kennung, kontext, onEntschieden, naechster }) {
  const [fall, setFall] = useState(null)
  const [fehler, setFehler] = useState('')
  const [entscheidung, setEntscheidung] = useState(null)
  const [andere, setAndere] = useState(null)
  const [auswahl, setAuswahl] = useState('')

  const laden = () => api(`/api/protokolle/${encodeURIComponent(kennung)}`).then((d) => (d.success ? setFall(d.protokoll) : setFehler(d.message)))
  useEffect(() => { laden() }, [kennung])

  if (fehler) return <section className="karte"><div className="meldung meldung--fehler">{fehler}</div></section>
  if (!fall) return <section className="karte"><div className="laden">Lade Bericht …</div></section>

  const kandidaten = fall.vorschlaege.slice(0, 3)
  const objektPfad = kontext.objekte.find((o) => o.id === fall.objekt_id)?.pfad

  async function zuordnen(terminIds, text) {
    const antwort = await api(`/api/protokolle/${fall.id}/bestaetigen`, { method: 'POST', body: { terminIds } })
    if (!antwort.success) return setFehler(antwort.message)
    setEntscheidung({ text, hinweis: 'Die Ampel ist jetzt grün. Mängel aus dem Bericht hängen an der gewählten Anlage.' })
    onEntschieden(null)
  }

  async function rueckgaengig() {
    await api(`/api/protokolle/${fall.id}/aufheben`, { method: 'POST' })
    setEntscheidung(null)
    onEntschieden(null)
    laden()
  }

  async function andereLaden() {
    const d = await api(`/api/termine?objektId=${fall.objekt_id}`)
    setAndere((d.termine || []).filter((t) => t.status === 'offen'))
  }

  if (fall.zuordnung !== 'pruefen' && !entscheidung) {
    return (
      <section className="karte prueffall">
        <div className="banner banner--gruen"><span>✓</span><span>Dieser Bericht ist bereits zugeordnet: {fall.termine.map((t) => `${t.anlage}, ${ART[t.art]} ${datum(t.faellig_am)}`).join(' und ')}.</span></div>
      </section>
    )
  }

  return (
    <section className="karte prueffall">
      <div className="prueffall__kopf">
        <div>
          <h2>{fall.dateiname}</h2>
          <div className="leise">{fall.nummer} · eingegangen {datum(fall.eingegangen_am)} · durchgeführt {datum(fall.durchfuehrung_am)}</div>
          {fehlendeAngaben(fall.pflichtangaben)?.length > 0 && <div className="leise">Im Bericht nicht gefunden: {fehlendeAngaben(fall.pflichtangaben).join(', ')}</div>}
          {fall.anhaenge?.map((a) => <div key={a.id} className="leise">Nachgereicht: <a href={`/api/anhaenge/${a.id}/datei`} target="_blank" rel="noreferrer">{a.dateiname}</a></div>)}
        </div>
        <a className="btn btn--klein" href={`/api/protokolle/${fall.id}/datei`} target="_blank" rel="noreferrer">Bericht vollständig öffnen ↗</a>
      </div>

      {entscheidung ? (
        <div className="banner banner--gruen" role="status">
          <span>✓</span>
          <span><strong>{entscheidung.text}</strong><br />{entscheidung.hinweis}</span>
          <button className="btn btn--klein" onClick={rueckgaengig}>Rückgängig</button>
          {naechster ? (
            <Link className="btn btn--klein btn--primaer" to={baueAdresse(kontext.basis, 'nachweise', 'prueffaelle', naechster)}>Nächster Prüffall</Link>
          ) : (
            objektPfad && <Link className="btn btn--klein" to={baueAdresse(objektPfad, 'uebersicht')}>Zum Objekt</Link>
          )}
        </div>
      ) : (
        <>
          {fall.text && <pre className="prueffall__text">{fall.text.split('\n').slice(0, 12).join('\n')}</pre>}
          <div className="prueffall__warum">
            <strong>Warum unsicher?</strong> {warumUnsicher(kandidaten)}
          </div>
          <div className="prueffall__kandidaten">
            {kandidaten.map((v) => (
              <div key={v.termin_id} className="kandidat">
                <div className="kandidat__kopf">
                  <div>
                    <strong>{v.anlage}</strong>
                    <div className="leise">{ART[v.art] || 'Leistung'}{v.pos_nr ? ` · Pos. ${v.pos_nr}` : ''} · Frist {datum(v.faellig_am)}</div>
                  </div>
                  <span className={`chip ${v.score >= 0.5 ? 'chip--gruen' : ''}`}>{passtText(v.score)}</span>
                </div>
                <ul className="kandidat__gruende">
                  {(v.gruende || []).map((g, i) => (
                    <li key={i} className={g.punkte < 0 || g.gegen ? 'kandidat__grund--gegen' : ''}>{g.punkte < 0 || g.gegen ? '✗' : '✓'} {g.text}</li>
                  ))}
                  {!(v.gruende || []).some((g) => g.merkmal === 'equipment' || g.merkmal === 'position') && <li className="leise">– keine Equipment-Nr., keine LV-Position</li>}
                </ul>
                <button className="btn btn--primaer" onClick={() => zuordnen([v.termin_id], `Zugeordnet: ${v.anlage}, ${ART[v.art] || 'Leistung'} ${datum(v.faellig_am)}`)}>
                  Das ist {v.anlage}
                </button>
              </div>
            ))}
          </div>
          <div className="zeile">
            {kandidaten.length >= 2 && (
              <button className="btn" onClick={() => zuordnen(kandidaten.slice(0, 2).map((v) => v.termin_id), `Ein Bericht, zwei Nachweise: ${kandidaten[0].anlage} und ${kandidaten[1].anlage}`)}>
                Gilt für beide Anlagen
              </button>
            )}
            <button className="btn" onClick={() => setEntscheidung({ text: 'Der Fall bleibt offen.', hinweis: 'Er erscheint weiter unter „Bitte prüfen“, bis Sie ihn entscheiden.' })}>
              Erst bei der Firma nachfragen
            </button>
            {andere === null ? (
              <button className="btn" onClick={andereLaden}>Keine davon …</button>
            ) : (
              <span className="zeile">
                <select value={auswahl} onChange={(e) => setAuswahl(e.target.value)} aria-label="Anderen offenen Termin wählen">
                  <option value="">– anderen offenen Termin wählen –</option>
                  {andere.map((t) => <option key={t.id} value={t.id}>{datum(t.faellig_am)} · {t.anlage} · {ART[t.art]}</option>)}
                </select>
                <button
                  className="btn btn--primaer"
                  disabled={!auswahl}
                  onClick={() => {
                    const t = andere.find((x) => x.id === Number(auswahl))
                    zuordnen([t.id], `Zugeordnet: ${t.anlage}, ${ART[t.art]} ${datum(t.faellig_am)}`)
                  }}
                >
                  Zuordnen
                </button>
              </span>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function warumUnsicher(kandidaten) {
  if (kandidaten.length === 0) return 'Der Bericht passt zu keiner Anlage dieses Objekts. Vielleicht gehört er zu einem anderen Objekt.'
  const [a, b] = kandidaten
  // Upload-Seite: Der Bericht passt, aber die Leistung ist an eine andere Firma vergeben (protokollModel.verarbeite)
  const firma = (a.gruende || []).find((g) => g.merkmal === 'firma')
  if (firma && (!b || a.score - b.score >= 0.15)) return `Am besten passt ${a.anlage}. ${firma.text}; deshalb ordnet PROOFM ihn nicht selbst zu.`
  const ohneMerkmal = !kandidaten.some((v) => (v.gruende || []).some((g) => g.merkmal === 'equipment' || g.merkmal === 'position'))
  const merkmal = ohneMerkmal ? ' Er nennt keine Equipment-Nr. und keine LV-Position.' : ''
  if (b && a.score - b.score < 0.15) return `Der Bericht passt auf ${a.anlage} und ${b.anlage} fast gleich gut.${merkmal}`
  return `Am besten passt ${a.anlage}, aber nicht sicher genug für eine automatische Zuordnung.${merkmal}`
}
