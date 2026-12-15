import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Rahmen from './components/Rahmen'
import Login from './pages/Login'
import Portal from './pages/Portal'
import Wegweiser from './pages/Wegweiser'
import { ROLLE } from './begriffe'
import { api } from './api'

// Eine Route für alle angemeldeten Seiten: Rahmen liest Ebene, Modul, Unterseite und Filter aus der Adresse.
export default function App() {
  // null = Session wird noch geprüft
  const [session, setSession] = useState(null)

  const ladeSession = () => api('/api/session').then(setSession)
  useEffect(() => { ladeSession() }, [])
  useEffect(() => {
    if (ROLLE[session?.oberflaeche]) document.title = `PROOFM ${ROLLE[session.oberflaeche]}`
  }, [session?.oberflaeche])

  if (session === null) return <div className="laden">Lade …</div>

  return (
    <BrowserRouter>
      <Routes>
        {/* Upload-Seite für Betriebe: ohne Anmeldung, ohne Navigation (/portal bleibt für alte Links) */}
        <Route path="/upload/:token" element={<Portal />} />
        <Route path="/portal/:token" element={<Portal />} />
        {/* Ohne Subdomain (oberflaeche null) keine Anmeldung, nur der Weg zu den drei Ebenen */}
        {session.oberflaeche === null ? (
          <Route path="*" element={<Wegweiser />} />
        ) : (
          <>
            <Route path="/login" element={session.loggedIn ? <NachLogin session={session} /> : <Login ebene={session.oberflaeche} onLogin={ladeSession} />} />
            <Route path="*" element={session.loggedIn ? <Rahmen session={session} onSession={ladeSession} /> : <ZurAnmeldung />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  )
}

// Nach der Anmeldung: zurück zur angefragten Adresse, sonst zur persönlichen Startseite
function NachLogin({ session }) {
  const weiter = new URLSearchParams(useLocation().search).get('weiter')
  const ziel = weiter && weiter.startsWith('/') && !weiter.startsWith('//') ? weiter : session.startseite || '/'
  return <Navigate to={ziel} replace />
}

function ZurAnmeldung() {
  const { pathname, search } = useLocation()
  const weiter = pathname === '/' ? '' : `?weiter=${encodeURIComponent(pathname + search)}`
  return <Navigate to={`/login${weiter}`} replace />
}
