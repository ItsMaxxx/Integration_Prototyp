import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { MODULE, MEINE, baueAdresse, mitSicht, modul as modulDef, parseAdresse, unterseitenFuer } from '../lib/adresse'
import Footer from './Footer'
import { KeinZugriff, NichtGefunden } from '../pages/Fehlerseiten'
import Uebersicht from '../pages/Uebersicht'
import Cockpit from '../pages/Cockpit'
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

// Rahmen für alle angemeldeten Seiten: Reiter (Module), Brotkrumen (Ebene), Seitenleiste (Unterseiten).
// Löst den Ebenen-Teil der Adresse über das Backend auf und zeigt bei 403/404 die passende Fehlerseite.
export default function Rahmen({ session, onSession }) {
  const { pathname, hash } = useLocation()
  const adresse = useMemo(() => parseAdresse(pathname), [pathname])
  const [aufloesung, setAufloesung] = useState({ schluessel: null })
  const [zaehler, setZaehler] = useState(null)
  const [alleObjekte, setAlleObjekte] = useState(null)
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
  // Niederlassung oder Bereich, wenn die Adresse auf dieser Ebene liegt
  const einheit = bereit && ['niederlassung', 'bereich'].includes(adresse.ebene) ? aufloesung[adresse.ebene] : null
  const sicht = bereit && aufloesung.objekt ? `objektId=${aufloesung.objekt.id}` : einheit ? `einheitId=${einheit.id}` : ''
  const ansichtId = session.user?.ansichtId
  useEffect(() => {
    if (!bereit || aufloesung.status !== 200) return
    api(mitSicht('/api/zaehler', { sicht })).then((d) => setZaehler(d.zaehler || null))
  }, [bereit, sicht, version, pathname, ansichtId])
  useEffect(() => {
    api('/api/objekte').then((d) => setAlleObjekte(d.objekte || []))
  }, [version, ansichtId])

  if (adresse.ebene === 'start') return <Navigate to={session.startseite || `${MEINE}/uebersicht`} replace />

  // Objekte der Ebene: bei Niederlassung und Bereich nur die darunter
  const objekte = einheit ? (alleObjekte || []).filter((o) => o.pfad?.startsWith(`${einheit.pfad}/`)) : alleObjekte || []
  const ohneEbene = ['einstellungen', 'hilfe'].includes(adresse.ebene)
  const basis = aufloesung.objekt?.pfad || einheit?.pfad || (ohneEbene ? session.heim : MEINE)
  const kontext = {
    ...adresse,
    basis,
    sicht,
    einheit,
    objekt: aufloesung.objekt || null,
    anlage: aufloesung.anlage || null,
    objekte,
    zaehler,
    session,
    aktualisieren: () => setVersion((v) => v + 1),
  }

  let inhalt
  if (!adresse.gueltig) inhalt = <NichtGefunden />
  else if (!bereit || !alleObjekte) inhalt = <div className="laden">Lade …</div>
  else if (aufloesung.status === 404) inhalt = <NichtGefunden />
  else if (aufloesung.status === 403) inhalt = <KeinZugriff />
  else if (adresse.ebene === 'hilfe') inhalt = <Hilfe />
  else {
    // Niederlassung und Bereich haben eine eigene Übersicht mit eigenen Kennzahlen
    const Seite = einheit && adresse.modul === 'uebersicht' ? Cockpit : SEITEN[adresse.modul]
    inhalt = (
      <div className="rahmen__koerper">
        <Seitenleiste kontext={kontext} />
        <div className="rahmen__seite">
          <Seite kontext={kontext} key={`${ansichtId}|${schluessel}|${adresse.modul}|${adresse.unterseite}`} />
        </div>
      </div>
    )
  }

  return (
    <>
      <Kopf kontext={kontext} aufloesung={bereit ? aufloesung : {}} onSession={onSession} />
      <main>{inhalt}</main>
      <Footer />
    </>
  )
}

const ROLLE_KURZ = { niederlassungsleitung: 'Niederlassung', bereichsleitung: 'Bereich', objektleitung: 'Objektleitung', admin: 'Alle' }

function Kopf({ kontext, aufloesung, onSession }) {
  const navigate = useNavigate()
  const [kopiert, setKopiert] = useState(false)
  const { session, zaehler } = kontext
  const zahlen = { nachweise: zaehler?.prueffaelle, maengel: zaehler?.maengelOffen }

  async function logout() {
    await api('/api/logout', { method: 'POST' })
    await onSession()
    navigate('/login')
  }

  // Andere Rolle: die Session kennt danach nur noch deren Objekte, also auf deren Startseite wechseln
  async function ansichtWechseln(id) {
    if (id === session.user.ansichtId) return
    const antwort = await api('/api/ansicht', { method: 'POST', body: { ansichtId: id } })
    if (!antwort.success) return
    navigate(antwort.startseite)
    await onSession()
  }

  function kopieren() {
    navigator.clipboard?.writeText(location.href)
    setKopiert(true)
    setTimeout(() => setKopiert(false), 1800)
  }

  return (
    <header className="kopf">
      <div className="kopf__zeile">
        <Link to={`${session.heim}/uebersicht`} className="kopf__logo" aria-label="PROOFM, zur Übersicht">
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
          <NavLink to="/einstellungen" className={({ isActive }) => `reiter ${isActive ? 'reiter--aktiv' : ''}`}>⚙ Einstellungen</NavLink>
          <NavLink to="/hilfe" className={({ isActive }) => `reiter ${isActive ? 'reiter--aktiv' : ''}`}>Hilfe</NavLink>
          <button className="btn btn--klein" onClick={logout}>Abmelden</button>
        </div>
      </div>
      <div className="kopf__ebene">
        <Krumen kontext={kontext} aufloesung={aufloesung} />
        <div className="kopf__rechts">
          {session.user?.ansichten?.length > 1 && (
            <div className="segmente kopf__ansicht" role="group" aria-label="Ansicht als">
              <span className="segmente__titel">Ansicht als</span>
              {[...session.user.ansichten].reverse().map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`segment ${a.id === session.user.ansichtId ? 'segment--aktiv' : ''}`}
                  aria-pressed={a.id === session.user.ansichtId}
                  title={a.einheitName || undefined}
                  onClick={() => ansichtWechseln(a.id)}
                >
                  {ROLLE_KURZ[a.rolle]}
                </button>
              ))}
            </div>
          )}
          <span
            className={`chip ${session.kiAktiv ? 'chip--gruen' : ''}`}
            title={session.kiAktiv ? 'Berichte und LVs werden zusätzlich von der KI Claude gelesen' : 'Zuordnung nur über feste Regeln (kein KI-Schlüssel hinterlegt)'}
          >
            {session.kiAktiv ? 'KI aktiv' : 'Regelbasiert'}
          </span>
          <span className="kopf__user">{session.user?.name}</span>
          <button className="btn btn--klein" onClick={kopieren} title="Adresse dieser Ansicht inklusive Filter kopieren">
            {kopiert ? '✓ Kopiert' : 'Link kopieren'}
          </button>
        </div>
      </div>
    </header>
  )
}

// Ebene als Brotkrumen. Ebenen über der eigenen sind sichtbar, aber nicht anklickbar. Ein Klick bleibt im Modul.
function Krumen({ kontext, aufloesung }) {
  const ohneEbene = ['einstellungen', 'hilfe'].includes(kontext.ebene)
  const istObjektleitung = kontext.session.user?.rolle === 'objektleitung'
  const modul = ohneEbene ? 'uebersicht' : kontext.modul
  const krumen = []
  if (istObjektleitung || kontext.ebene === 'meine') {
    krumen.push({ text: `${istObjektleitung ? 'Meine Objekte' : 'Alle Objekte'}${kontext.ebene === 'meine' ? ` (${kontext.objekte.length})` : ''}`, to: baueAdresse(MEINE, modul) })
  }
  for (const ebene of ['niederlassung', 'bereich']) {
    const e = aufloesung[ebene]
    if (e) krumen.push({ text: e.name, to: e.zugriff ? baueAdresse(e.pfad, modul) : undefined, gesperrt: !e.zugriff })
  }
  if (aufloesung.objekt) krumen.push({ text: aufloesung.objekt.name, to: baueAdresse(aufloesung.objekt.pfad, modul) })
  if (aufloesung.anlage) {
    krumen.push({ text: `${aufloesung.anlage.name}${aufloesung.anlage.equipment_nr ? ` ${aufloesung.anlage.equipment_nr}` : ''}`, to: aufloesung.anlage.pfad })
  }
  if (ohneEbene && !istObjektleitung) krumen.push({ text: 'Zu meiner Übersicht', to: `${kontext.session.heim}/uebersicht` })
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
    'maengel/offen': [z.maengelOffen, 'leise'],
    'maengel/freigabe': [z.maengelFreigabe, 'gelb'],
    'uebersicht/objekte': [z.objekte, 'leise'],
    'uebersicht/entscheidungen': [z.entscheidungen, 'gelb'],
    'anlagen/liste': [z.anlagen, 'leise'],
  }
  const basis = kontext.ebene === 'einstellungen' ? '' : kontext.basis
  const aktiv = kontext.ebene === 'anlage' ? 'liste' : kontext.unterseite
  return (
    <nav className="leiste" aria-label="Unterseiten">
      <div className="leiste__titel">{m.titel}</div>
      {unterseitenFuer(m, kontext.ebene).map(([id, titel]) => {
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
