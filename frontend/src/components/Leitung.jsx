import { useSearchParams } from 'react-router-dom'
import { euro } from '../api'

// Gemeinsame Bausteine der Seiten für Bereichs- und Niederlassungsleitung

export const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`
export const ohneCent = (betrag) => euro(betrag).replace(',00', '')
export const quoteText = (q) => (q === null ? '–' : `${q} %`)
export const quoteFarbe = (q, ziele) => (q === null ? undefined : q >= ziele.zielQuote ? 'gruen' : q >= ziele.eingreifenUnter ? 'gelb' : 'rot')
export const trend = (n) => (n === null ? '–' : n === 0 ? '±0' : `${n > 0 ? '▲' : '▼'} ${Math.abs(n)}`)

export const isoDatum = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Filter stehen in der Adresse; der Standardwert wird weggelassen
export function useFilter() {
  const [suche, setSuche] = useSearchParams()
  const setze = (schluessel, wert, standard = 'alle') => {
    const neu = new URLSearchParams(suche)
    if (!wert || wert === standard) neu.delete(schluessel)
    else neu.set(schluessel, wert)
    setSuche(neu, { replace: true })
  }
  return [suche, setze]
}

// Das über ?objekt=… gewählte Objekt oder null = alle Objekte der Ebene
export const gewaehltesObjekt = (kontext, suche) => kontext.objekte.find((o) => o.slug === suche.get('objekt')) || null

// Setzt Filter in der Adresse; null oder leer entfernt einen Filter
function useFilterSetzen() {
  const [suche, setSuche] = useSearchParams()
  return (werte) => {
    const neu = new URLSearchParams(suche)
    for (const [schluessel, wert] of Object.entries(werte)) wert ? neu.set(schluessel, wert) : neu.delete(schluessel)
    setSuche(neu, { replace: true })
  }
}

const imBereich = (objekt, bereich) => objekt.pfad?.startsWith(`${bereich.pfad}/`)

// Auswahl des Bereichs (nur Niederlassung); ein neuer Bereich hebt die Wahl des Objekts auf
export function Bereichsfilter({ kontext }) {
  const setze = useFilterSetzen()
  if (kontext.leitung !== 'niederlassung') return null
  return (
    <label className="filter__wahl">
      Bereich
      <select value={kontext.bereichWahl?.slug || 'alle'} onChange={(e) => setze({ bereich: e.target.value === 'alle' ? null : e.target.value, objekt: null })}>
        <option value="alle">Alle Bereiche</option>
        {kontext.bereiche.map((b) => <option key={b.id} value={b.slug}>{b.name}</option>)}
      </select>
    </label>
  )
}

// Auswahl „Alle Objekte“ oder eines. In der Niederlassung davor der Bereich; ohne gewählten Bereich stehen die Objekte
// nach Bereichen gruppiert, und die Wahl eines Objekts wählt seinen Bereich mit.
export function Objektfilter({ kontext, objekt, alle = 'Alle Objekte' }) {
  const setze = useFilterSetzen()
  const niederlassung = kontext.leitung === 'niederlassung'
  const gruppiert = niederlassung && !kontext.bereichWahl
  const optionen = (liste) => liste.map((o) => <option key={o.id} value={o.slug}>{o.name}</option>)
  function waehle(slug) {
    const neu = kontext.objekte.find((o) => o.slug === slug)
    setze({ objekt: neu?.slug, ...(niederlassung && neu ? { bereich: kontext.bereiche.find((b) => imBereich(neu, b))?.slug } : {}) })
  }
  return (
    <>
      <Bereichsfilter kontext={kontext} />
      <label className="filter__wahl">
        Objekt
        <select value={objekt?.slug || 'alle'} onChange={(e) => waehle(e.target.value)}>
          <option value="alle">{alle}</option>
          {gruppiert
            ? kontext.bereiche.map((b) => <optgroup key={b.id} label={b.name}>{optionen(kontext.objekte.filter((o) => imBereich(o, b)))}</optgroup>)
            : optionen(kontext.objekte)}
        </select>
      </label>
    </>
  )
}

// Zeilen der Summentabellen: in der Niederlassung ohne gewählten Bereich die Bereiche, sonst die Objekte.
// ids = Objekte der Zeile; bereich bzw. slug = was ein Klick auf den Namen filtert
export function gruppen(kontext) {
  if (kontext.leitung === 'niederlassung' && !kontext.bereichWahl) {
    return kontext.bereiche.map((b) => ({ name: b.name, bereich: b.slug, ids: kontext.objekte.filter((o) => imBereich(o, b)).map((o) => o.id) }))
  }
  return kontext.objekte.map((o) => ({ name: o.name, slug: o.slug, pfad: o.pfad, ids: [o.id] }))
}
export const nachBereich = (kontext) => kontext.leitung === 'niederlassung' && !kontext.bereichWahl

// Name einer Zeile; ein Klick filtert auf den Bereich bzw. das Objekt
export function Zeilenname({ zeile }) {
  const setze = useFilterSetzen()
  if (zeile.bereich) return <button type="button" className="textknopf" onClick={() => setze({ bereich: zeile.bereich, objekt: null })}>{zeile.name}</button>
  if (zeile.slug) return <button type="button" className="textknopf" onClick={() => setze({ objekt: zeile.slug })}>{zeile.name}</button>
  return zeile.name
}

export function Kopf({ titel, children }) {
  return (
    <div className="seite__kopf">
      <div>
        <h1>{titel}</h1>
        <p className="untertitel">{children}</p>
      </div>
    </div>
  )
}
