import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { MODULE, MEINE, baueAdresse, modul as modulDef, parseAdresse } from '../lib/adresse'
import Footer from './Footer'
import { KeinZugriff, NichtGefunden } from '../pages/Fehlerseiten'
import Uebersicht from '../pages/Uebersicht'
import Termine from '../pages/Termine'
import Nachweise from '../pages/Nachweise'
import Maengel from '../pages/Maengel'
import Anlagen from '../pages/Anlagen'
import Nachunternehmer from '../pages/Nachunternehmer'
import Einstellungen from '../pages/Einstellungen'
import Hilfe from '../pages/Hilfe'
import './Rahmen.css'

const SEITEN = { uebersicht: Uebersicht, termine: Termine, nachweise: Nachweise, maengel: Maengel, anlagen: Anlagen, nachunternehmer: Nachunternehmer, einstellungen: Einstellungen }

// Rahmen für alle angemeldeten Seiten: Reiter (Module), Brotkrumen (Ebene), Seitenleiste (Unterseiten).
// Löst den Ebenen-Teil der Adresse über das Backend auf und zeigt bei 403/404 die passende Fehlerseite.
export default function Rahmen({ session, onLogout }) {
  const { pathname, hash } = useLocation()
  const adresse = useMemo(() => parseAdresse(pathname), [pathname])
  const [aufloesung, setAufloesung] = useState({ schluessel: null })
  const [zaehler, setZaehler] = useState(null)
  const [objekte, setObjekte] = useState([])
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

  const objektId = aufloesung.objekt?.id || null
  useEffect(() => {
    api(`/api/zaehler${objektId ? `?objektId=${objektId}` : ''}`).then((d) => setZaehler(d.zaehler || null))
  }, [objektId, version, pathname])
  useEffect(() => {
    api('/api/objekte').then((d) => setObjekte(d.objekte || []))
  }, [version])

  if (adresse.ebene === 'start') return <Navigate to={session.startseite || `${MEINE}/uebersicht`} replace />

  const bereit = aufloesung.schluessel === schluessel
  const basis = aufloesung.objekt?.pfad || MEINE
  const kontext = {
    ...adresse,
    basis,
    objekt: aufloesung.objekt || null,
    anlage: aufloesung.anlage || null,
    objekte,
    zaehler,
    session,
    aktualisieren: () => setVersion((v) => v + 1),
  }

  let inhalt
  if (!adresse.gueltig) inhalt = <NichtGefunden />
  else if (!bereit) inhalt = <div className="laden">Lade …</div>
  else if (aufloesung.status === 404) inhalt = <NichtGefunden />
  else if (aufloesung.status === 403 || adresse.ebene === 'niederlassung' || adresse.ebene === 'bereich') inhalt = <KeinZugriff />
  else if (adresse.ebene === 'hilfe') inhalt = <Hilfe />
  else {
    const Seite = SEITEN[adresse.modul]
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
      <Kopf kontext={kontext} aufloesung={bereit ? aufloesung : {}} onLogout={onLogout} />
      <main>{inhalt}</main>
      <Footer />
    </>
  )
}

function Kopf({ kontext, aufloesung, onLogout }) {
  const navigate = useNavigate()
  const [kopiert, setKopiert] = useState(false)
  const { session, zaehler } = kontext
  const zahlen = { nachweise: zaehler?.prueffaelle, maengel: zaehler?.maengelOffen }

  async function logout() {
    await api('/api/logout', { method: 'POST' })
    await onLogout()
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
        <Link to={`${MEINE}/uebersicht`} className="kopf__logo" aria-label="PROOFM, zur Übersicht">
          <span className="kopf__haken">✓</span> PROOFM
        </Link>
        <nav className="kopf__reiter" aria-label="Module">
          {MODULE.map((m) => (
            <Link
              key={m.id}
              to={baueAdresse(kontext.basis, m.id)}
              className={`reiter ${kontext.modul === m.id ? 'reiter--aktiv' : ''}`}
              aria-current={kontext.modul === m.id ? 'page' : undefined}
            >
              {m.titel}
              {zahlen[m.id] > 0 && <span className={`zahl ${m.id === 'maengel' ? 'zahl--gelb' : ''}`}>{zahlen[m.id]}</span>}
            </Link>
          ))}
        </nav>
        <div className="kopf__rechts">
          <span
            className={`chip ${session.kiAktiv ? 'chip--gruen' : ''}`}
            title={session.kiAktiv ? 'Berichte und LVs werden zusätzlich von der KI Claude gelesen' : 'Zuordnung nur über feste Regeln (kein KI-Schlüssel hinterlegt)'}
          >
            {session.kiAktiv ? 'KI aktiv' : 'Regelbasiert'}
          </span>
          <span className="kopf__user">{session.user?.name}</span>
          <NavLink to="/einstellungen" className={({ isActive }) => `reiter ${isActive ? 'reiter--aktiv' : ''}`}>⚙ Einstellungen</NavLink>
          <NavLink to="/hilfe" className={({ isActive }) => `reiter ${isActive ? 'reiter--aktiv' : ''}`}>Hilfe</NavLink>
          <button className="btn btn--klein" onClick={logout}>Abmelden</button>
        </div>
      </div>
      <div className="kopf__ebene">
        <Krumen kontext={kontext} aufloesung={aufloesung} />
        <button className="btn btn--klein" onClick={kopieren} title="Adresse dieser Ansicht inklusive Filter kopieren">
          {kopiert ? '✓ Kopiert' : 'Link kopieren'}
        </button>
      </div>
    </header>
  )
}

// Ebene als Brotkrumen. Ebenen über der eigenen sind sichtbar, aber nicht anklickbar.
function Krumen({ kontext, aufloesung }) {
  const anzahl = kontext.objekte.length
  const krumen = [{ text: `Meine Objekte (${anzahl})`, to: baueAdresse(MEINE, kontext.modul === 'einstellungen' ? 'uebersicht' : kontext.modul) }]
  if (aufloesung.objekt) {
    krumen.push({ text: aufloesung.niederlassung.name, gesperrt: true })
    krumen.push({ text: aufloesung.bereich.name, gesperrt: true })
    krumen.push({ text: aufloesung.objekt.name, to: baueAdresse(aufloesung.objekt.pfad, kontext.modul) })
  }
  if (aufloesung.anlage) {
    krumen.push({ text: `${aufloesung.anlage.name}${aufloesung.anlage.equipment_nr ? ` ${aufloesung.anlage.equipment_nr}` : ''}`, to: aufloesung.anlage.pfad })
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
              <span className={letzte ? 'krumen__aktuell' : 'krumen__gesperrt'} title={k.gesperrt ? 'Keine Berechtigung für diese Ebene' : undefined}>
                {k.text}
              </span>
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
  const m = modulDef(kontext.modul)
  const z = kontext.zaehler || {}
  const zahlen = {
    'termine/ueberfaellig': [z.ueberfaellig, 'rot'],
    'termine/beauftragung-offen': [z.beauftragen, 'gelb'],
    'nachweise/prueffaelle': [z.prueffaelle, 'blau'],
    'maengel/offen': [z.maengelOffen, 'gelb'],
    'anlagen/liste': [z.anlagen, 'leise'],
  }
  const basis = kontext.ebene === 'einstellungen' ? '' : kontext.basis
  const aktiv = kontext.ebene === 'anlage' ? 'liste' : kontext.unterseite
  return (
    <nav className="leiste" aria-label="Unterseiten">
      <div className="leiste__titel">{m.titel}</div>
      {m.unterseiten.map(([id, titel]) => {
        const [zahl, farbe] = zahlen[`${m.id}/${id}`] || []
        return (
          <Link key={id} to={baueAdresse(basis, m.id, id)} className={`leiste__link ${aktiv === id ? 'leiste__link--aktiv' : ''}`} aria-current={aktiv === id ? 'page' : undefined}>
            <span>{titel}</span>
            {zahl > 0 && <span className={`zahl zahl--${farbe}`}>{zahl}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
