import { useState } from 'react'
import { api } from '../api'
import { ROLLE } from '../begriffe'
import './Login.css'

// ebene: objekt | bereich | niederlassung, aus der Subdomain. Hier kommt nur ein Konto dieser Ebene hinein.
export default function Login({ ebene, onLogin }) {
  const [email, setEmail] = useState('')
  const [passwort, setPasswort] = useState('')
  const [fehler, setFehler] = useState('')
  const [laedt, setLaedt] = useState(false)

  async function absenden(e) {
    e.preventDefault()
    setFehler('')
    setLaedt(true)
    const antwort = await api('/api/login', { method: 'POST', body: { email, passwort } })
    setLaedt(false)
    if (antwort.success) onLogin()
    else setFehler(antwort.message || 'Login fehlgeschlagen.')
  }

  return (
    <div className="login">
      <form className="karte login__box" onSubmit={absenden}>
        <div className="login__logo">
          <span className="header__haken">✓</span> PROOFM
        </div>
        <div>
          <h1 className="login__ebene">Anmeldung {ROLLE[ebene]}</h1>
          <p className="untertitel">Vom Leistungsverzeichnis zum lückenlosen Nachweis.</p>
        </div>
        {fehler && <div className="meldung meldung--fehler">{fehler}</div>}
        <label>
          E-Mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />
        </label>
        <label>
          Passwort
          <input type="password" value={passwort} onChange={(e) => setPasswort(e.target.value)} required />
        </label>
        <button className="btn btn--primaer" disabled={laedt}>
          {laedt ? 'Anmelden …' : 'Anmelden'}
        </button>
        <p className="leise">Die Demo-Zugänge stehen in der README.</p>
      </form>
    </div>
  )
}
