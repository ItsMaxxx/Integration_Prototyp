import { useLocation } from 'react-router-dom'
import './Login.css'

const EBENEN = [
  ['objekt', 'Objektleitung', 'Ihr Objekt: Termine, Nachweise, Mängel und Anlagen'],
  ['bereich', 'Bereichsleitung', 'Die Objekte Ihres Bereichs'],
  ['niederlassung', 'Niederlassungsleitung', 'Die Bereiche Ihrer Niederlassung'],
]

// Adresse ohne Ebene (z. B. localhost:8080): Jede Ebene hat ihre eigene Subdomain und Anmeldung.
// Wer einem Link folgt, landet nach der Wahl an derselben Stelle.
export default function Wegweiser() {
  const { pathname, search } = useLocation()
  const ziel = pathname === '/login' ? '/' : pathname + search
  return (
    <div className="login">
      <div className="karte login__box">
        <div className="login__logo">
          <span className="header__haken">✓</span> PROOFM
        </div>
        <p className="untertitel">Jede Ebene hat eine eigene Adresse und eine eigene Anmeldung.</p>
        <nav className="wegweiser" aria-label="Anmeldung wählen">
          {EBENEN.map(([id, titel, text]) => (
            <a key={id} className="wegweiser__ebene" href={`${location.protocol}//${id}.${location.host}${ziel}`}>
              <strong>{titel}</strong>
              <span className="leise">{text}</span>
            </a>
          ))}
        </nav>
      </div>
    </div>
  )
}
