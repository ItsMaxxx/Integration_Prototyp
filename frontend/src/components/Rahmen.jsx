import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { alteAdresse, baueAdresse, mitSicht, modulFuer, moduleFuer, parseAdresse, unterseitenFuer } from '../lib/adresse'
import Fehlergrenze from './Fehlergrenze'
import Footer from './Footer'
import { ROLLE } from '../begriffe'
import { KeinObjekt, KeinZugriff, NichtGefunden } from '../pages/Fehlerseiten'
import Uebersicht from '../pages/Uebersicht'
import Cockpit from '../pages/Cockpit'
import Objekte from '../pages/Objekte'
import Bereiche from '../pages/Bereiche'
import Objektblatt from '../pages/Objektblatt'
import Entscheidungen from '../pages/Entscheidungen'
import TermineLeitung from '../pages/TermineLeitung'
import MaengelLeitung from '../pages/MaengelLeitung'
import Termine from '../pages/Termine'
import Nachweise from '../pages/Nachweise'
import Maengel from '../pages/Maengel'
import Anlagen from '../pages/Anlagen'
import Nachunternehmer from '../pages/Nachunternehmer'
import Berichte from '../pages/Berichte'
import Einstellungen from '../pages/Einstellungen'
import Hilfe from '../pages/Hilfe'
import './Rahmen.css'

const SEITEN = { uebersicht: Uebersicht, termine: Termine, nachweise: Nachweise, maengel: Maengel, anlagen: Anlagen, berichte: Berichte, nachunternehmer: Nachunternehmer, einstellungen: Einstellungen }
// Bereichs- und Niederlassungsleitung: eigene Seiten mit Summen
const SEITEN_LEITUNG = { uebersicht: Cockpit, bereiche: Bereiche, objekte: Objekte, entscheidungen: Entscheidungen, termine: TermineLeitung, maengel: MaengelLeitung, berichte: Berichte, nachunternehmer: Nachunternehmer, einstellungen: Einstellungen }

// Rahmen für alle angemeldeten Seiten: Reiter (Module), Brotkrumen (Ebene), Seitenleiste (Unterseiten).
// Löst den Ebenen-Teil der Adresse über das Backend auf und zeigt bei 403/404 die passende Fehlerseite.
export default function Rahmen({ session, onSession }) {
  const { pathname, search, hash } = useLocation()
  // Ebene der Leitung ('bereich' | 'niederlassung') oder false für die Objektleitung
  const leitung = { bereichsleitung: 'bereich', niederlassungsleitung: 'niederlassung' }[session.user?.rolle] || false
  const adresse = useMemo(() => parseAdresse(pathname, leitung), [pathname, leitung])
  const [aufloesung, setAufloesung] = useState({ schluessel: null })
  const [zaehler, setZaehler] = useState(null)
  const [alleObjekte, setAlleObjekte] = useState(null)
  // Bereiche der Niederlassung; null = noch nicht geladen
  const [bereiche, setBereiche] = useState(leitung === 'niederlassung' ? null : [])
  const [version, setVersion] = useState(0)

  const s = adresse.slugs || {}
  const schluessel = [s.niederlassung, s.bereich, s.objekt, s.anlage].filter(Boolean).join('/')

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname])

  // Ebene auflösen (nur wenn sich der Ebenen-Teil der Adresse ändert)
  useEffect(() => {
    if (!schluessel) return setAufloesung({ schluessel: '', status: 200 })
    let aktuell = true
    const pfad = '/' + [s.niederlassung, s.bereich, s.objekt].filter(Boolean).join('/')
    api(`/api/aufloesen?pfad=${encodeURIComponent(pfad)}&anlage=${encodeURIComponent(s.anlage || '')}`).then((d) => {
      if (aktuell) setAufloesung({ schluessel, status: d._status, ...d })
    })
    return () => { aktuell = false }
  }, [schluessel])

  const bereit = aufloesung.schluessel === schluessel
  // Die Ebene der Leitung; öffnet sie ein Objekt, bleibt sie auf ihrer Ebene
  const einheit = bereit && leitung ? aufloesung[leitung] || null : null
  // Die Niederlassung filtert nach Bereich (?bereich=…); dann gelten alle Zahlen der Seite für diesen Bereich
  const bereichWahl = leitung === 'niederlassung' && adresse.ebene === 'niederlassung' ? (bereiche || []).find((b) => b.slug === new URLSearchParams(search).get('bereich')) || null : null
  const sicht = bereit && aufloesung.objekt ? `objektId=${aufloesung.objekt.id}` : bereichWahl ? `einheitId=${bereichWahl.id}` : einheit ? `einheitId=${einheit.id}` : ''
  // Die Zahlen der Leitung gelten immer für die ganze Ebene, auch im Objektblatt und in den Einstellungen
  const zaehlerSicht = leitung ? `einheitId=${einheit?.id ?? session.user?.einheitId}` : sicht
  useEffect(() => {
    if (!bereit || aufloesung.status !== 200) return
    api(mitSicht('/api/zaehler', { sicht: zaehlerSicht })).then((d) => setZaehler(d.zaehler || null))
  }, [bereit, zaehlerSicht, version, pathname])
  useEffect(() => {
    api('/api/objekte').then((d) => setAlleObjekte(d.objekte || []))
  }, [version])
  useEffect(() => {
    if (leitung !== 'niederlassung') return
    api('/api/einheiten').then((d) =>
      setBereiche((d.einheiten || []).filter((e) => e.typ === 'bereich').map((e) => ({ id: e.id, name: e.name, pfad: e.pfad, slug: e.pfad.split('/').pop() }))),
    )
  }, [leitung])

  const umgezogen = session.heim && alteAdresse(pathname, search, session.heim, leitung)
  if (umgezogen) return <Navigate to={umgezogen} replace />
  if (adresse.ebene === 'start' && session.heim) return <Navigate to={session.startseite} replace />

  // Objekte der Ebene bzw. des gewählten Bereichs
  const ueber = bereichWahl || einheit
  const objekte = ueber ? (alleObjekte || []).filter((o) => o.pfad?.startsWith(`${ueber.pfad}/`)) : alleObjekte || []
  const ohneEbene = ['einstellungen', 'hilfe'].includes(adresse.ebene)
  const basis = (!ohneEbene && (leitung ? einheit?.pfad : aufloesung.objekt?.pfad)) || session.heim
  const kontext = {
    ...adresse,
    leitung,
    // Gewähltes Objekt und gewählter Bereich bleiben beim Wechsel des Reiters gewählt (nur Leitung)
    objektWahl: leitung ? new URLSearchParams(search).get('objekt') : null,
    bereichWahl,
    bereiche: (bereiche || []).filter((b) => einheit && b.pfad.startsWith(`${einheit.pfad}/`)),
    basis,
    sicht,
    einheit,
    objekt: aufloesung.objekt || null,
    anlage: aufloesung.anlage || null,
    objekte,
    zaehler,
    session,
    aktualisieren: () => setVersion((v) => v + 1),
    sessionLaden: onSession,
  }

  let inhalt
  if (!session.heim && adresse.ebene !== 'hilfe') inhalt = <KeinObjekt />
  else if (!adresse.gueltig) inhalt = <NichtGefunden heim={session.heim} />
  else if (!bereit || !alleObjekte || !bereiche) inhalt = <div className="laden">Lade …</div>
  else if (aufloesung.status === 404) inhalt = <NichtGefunden heim={session.heim} />
  else if (aufloesung.status === 403) inhalt = <KeinZugriff heim={session.heim} />
  else if (adresse.ebene === 'hilfe') inhalt = <Hilfe session={session} />
  else {
    const Seite = !leitung ? SEITEN[adresse.modul] : adresse.ebene === 'objekt' ? Objektblatt : SEITEN_LEITUNG[adresse.modul]
    inhalt = (
      <div className="rahmen__koerper">
        <Seitenleiste kontext={kontext} />
        <div className="rahmen__seite">
          <Seite kontext={kontext} key={`${schluessel}|${adresse.modul}|${adresse.unterseite}`} />
        </div>
      </div>
    )
  }

  return (
    <>
      <Kopf kontext={kontext} aufloesung={bereit ? aufloesung : {}} onSession={onSession} />
      <main><Fehlergrenze key={`${schluessel}|${adresse.modul}|${adresse.unterseite}`}>{inhalt}</Fehlergrenze></main>
      <Footer />
    </>
  )
}

// Welche Filter beim Wechsel des Reiters erhalten bleiben: das Objekt, wo es eine Liste gibt, der Bereich überall
const MIT_OBJEKTFILTER = ['entscheidungen', 'termine', 'maengel', 'berichte', 'nachunternehmer']
const objektFilter = (kontext, modulId) => ({
  bereich: kontext.bereichWahl?.slug,
  objekt: MIT_OBJEKTFILTER.includes(modulId) ? kontext.objektWahl : null,
})

function Kopf({ kontext, aufloesung, onSession }) {
  const navigate = useNavigate()
  const [kopiert, setKopiert] = useState(false)
  const { session, zaehler } = kontext
  const zahlen = kontext.leitung ? { entscheidungen: zaehler?.entscheidungen } : { nachweise: zaehler?.prueffaelle, maengel: zaehler?.maengelOffen }

  async function logout() {
    await api('/api/logout', { method: 'POST' })
    await onSession()
    navigate('/login')
  }

  function kopieren() {
    navigator.clipboard?.writeText(location.href)
    setKopiert(true)
    setTimeout(() => setKopiert(false), 1800)
  }

  return (
    <header className="kopf">
      <div className="kopf__zeile">
        <Link to={session.heim ? `${session.heim}/uebersicht` : '/'} className="kopf__logo" aria-label="PROOFM, zur Übersicht">
          <span className="kopf__haken">✓</span> PROOFM
        </Link>
        <nav className="kopf__reiter" aria-label="Module">
          {session.heim && moduleFuer(kontext.leitung).map((m) => (
            <Link
              key={m.id}
              to={baueAdresse(kontext.basis, m.id, null, null, objektFilter(kontext, m.id))}
              className={`reiter ${kontext.modul === m.id ? 'reiter--aktiv' : ''}`}
              aria-current={kontext.modul === m.id ? 'page' : undefined}
            >
              {m.titel}
              {zahlen[m.id] > 0 && <span className={`zahl ${m.id === 'nachweise' ? '' : 'zahl--gelb'}`}>{zahlen[m.id]}</span>}
            </Link>
          ))}
        </nav>
        <div className="kopf__rechts">
          {session.heim && <NavLink to="/einstellungen" className={({ isActive }) => `reiter ${isActive ? 'reiter--aktiv' : ''}`}>⚙ Einstellungen</NavLink>}
          <NavLink to="/hilfe" className={({ isActive }) => `reiter ${isActive ? 'reiter--aktiv' : ''}`}>Hilfe</NavLink>
          <button className="btn btn--klein" onClick={logout}>Abmelden</button>
        </div>
      </div>
      <div className="kopf__ebene">
        <Krumen kontext={kontext} aufloesung={aufloesung} />
        <div className="kopf__rechts">
          <span
            className={`chip ${session.kiAktiv ? 'chip--gruen' : ''}`}
            title={session.kiAktiv ? 'Berichte und LVs werden zusätzlich von der KI Claude gelesen' : 'Zuordnung nur über feste Regeln (kein KI-Schlüssel hinterlegt)'}
          >
            {session.kiAktiv ? 'KI aktiv' : 'Regelbasiert'}
          </span>
          <span className="kopf__user">{session.user?.name} · {ROLLE[session.oberflaeche]}</span>
          <button className="btn btn--klein" onClick={kopieren} title="Adresse dieser Ansicht inklusive Filter kopieren">
            {kopiert ? '✓ Kopiert' : 'Link kopieren'}
          </button>
        </div>
      </div>
    </header>
  )
}

// Ebene als Brotkrumen; ein Klick bleibt im Modul. Die Objektleitung hat genau ein Objekt und sieht nur das Objekt
// und die Anlage, die Leitung ihre Ebene und was darunter liegt.
function Krumen({ kontext, aufloesung }) {
  const { session } = kontext
  const ohneEbene = ['einstellungen', 'hilfe'].includes(kontext.ebene)
  const istObjektleitung = session.user?.rolle === 'objektleitung'
  const modul = ohneEbene || kontext.ebene === 'objekt' ? 'uebersicht' : kontext.modul
  const krumen = []
  const { niederlassung, bereich } = aufloesung
  if (kontext.leitung === 'niederlassung' && niederlassung) {
    // Der Bereich ist für die Niederlassung ein Filter auf ihrer eigenen Ebene
    const gewaehlt = kontext.bereichWahl || bereich
    krumen.push({ text: niederlassung.name, to: baueAdresse(niederlassung.pfad, modul) })
    if (gewaehlt) krumen.push({ text: gewaehlt.name, to: baueAdresse(niederlassung.pfad, modul, null, null, { bereich: gewaehlt.slug }) })
  } else if (kontext.leitung === 'bereich' && bereich) {
    krumen.push({ text: bereich.name, to: baueAdresse(bereich.pfad, modul) })
  }
  if (aufloesung.objekt) krumen.push({ text: aufloesung.objekt.name, to: baueAdresse(aufloesung.objekt.pfad, modul) })
  if (aufloesung.anlage) {
    krumen.push({ text: `${aufloesung.anlage.name}${aufloesung.anlage.equipment_nr ? ` ${aufloesung.anlage.equipment_nr}` : ''}`, to: aufloesung.anlage.pfad })
  }
  if (ohneEbene && session.heim) {
    const eigenes = istObjektleitung && kontext.objekte.find((o) => o.pfad === session.heim)
    krumen.push({ text: eigenes ? eigenes.name : 'Zu meiner Übersicht', to: `${session.heim}/uebersicht` })
  }
  if (kontext.ebene === 'einstellungen') krumen.push({ text: 'Einstellungen' })
  if (kontext.ebene === 'hilfe') krumen.push({ text: 'Hilfe' })

  return (
    <nav className="krumen" aria-label="Ebene">
      {krumen.map((k, i) => {
        const letzte = i === krumen.length - 1
        return (
          <span key={i} className="krumen__teil">
            {i > 0 && <span className="krumen__trenner">›</span>}
            {letzte || !k.to ? (
              <span className="krumen__aktuell">{k.text}</span>
            ) : (
              <Link to={k.to}>{k.text}</Link>
            )}
          </span>
        )
      })}
    </nav>
  )
}

function Seitenleiste({ kontext }) {
  const { leitung } = kontext
  const m = modulFuer(kontext.modul, leitung)
  const z = kontext.zaehler || {}
  const zahlen = {
    'termine/ueberfaellig': [z.ueberfaellig, 'rot'],
    'termine/beauftragung-offen': [z.beauftragen, 'gelb'],
    'nachweise/prueffaelle': [z.prueffaelle, 'blau'],
    'maengel/offen': [z.maengelOffen, 'leise'],
    'maengel/freigabe': [z.maengelFreigabe, 'gelb'],
    'anlagen/liste': [z.anlagen, 'leise'],
  }
  const zahlenLeitung = {
    'objekte/vergleich': [z.objekte, 'leise'],
    'bereiche/objekte': [z.objekte, 'leise'],
    'entscheidungen/offen': [z.entscheidungen, 'gelb'],
    'termine/ueberfaellig': [z.ueberfaellig, 'rot'],
  }
  const basis = kontext.ebene === 'einstellungen' ? '' : kontext.basis
  // Das Objektblatt gehört zur Liste der Objekte
  const aktiv = kontext.ebene === 'anlage' ? 'liste' : kontext.unterseite === 'blatt' ? (leitung === 'niederlassung' ? 'objekte' : 'vergleich') : kontext.unterseite
  return (
    <nav className="leiste" aria-label="Unterseiten">
      <div className="leiste__titel">{m.titel}</div>
      {unterseitenFuer(m, leitung).map(([id, titel]) => {
        const [zahl, farbe] = (leitung ? zahlenLeitung : zahlen)[`${m.id}/${id}`] || []
        return (
          <Link key={id} to={baueAdresse(basis, m.id, id, null, objektFilter(kontext, m.id))} className={`leiste__link ${aktiv === id ? 'leiste__link--aktiv' : ''}`} aria-current={aktiv === id ? 'page' : undefined}>
            <span>{titel}</span>
            {zahl > 0 && <span className={`zahl zahl--${farbe}`}>{zahl}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
