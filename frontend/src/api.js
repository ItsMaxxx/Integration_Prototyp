// Kleiner fetch-Wrapper: gleicher Ursprung (nginx bzw. Vite-Proxy) → Session-Cookie wird automatisch mitgeschickt.
// Die Antwort enthält zusätzlich _status (HTTP-Status), z. B. um 403 und 404 zu unterscheiden.

export async function api(pfad, { method = 'GET', body, form, headers = {} } = {}) {
  const optionen = { method, headers: { ...headers } }
  if (form) {
    optionen.body = form
  } else if (body !== undefined) {
    optionen.headers['Content-Type'] = 'application/json'
    optionen.body = JSON.stringify(body)
  }
  const response = await fetch(pfad, optionen)
  let daten = {}
  try {
    daten = await response.json()
  } catch {
    daten = { success: false, message: 'Ungültige Antwort vom Server.' }
  }
  // Abgelaufene Sitzung: zur Anmeldung und danach zurück an dieselbe Adresse
  if (response.status === 401 && !pfad.startsWith('/api/login') && !location.pathname.startsWith('/login')) {
    location.href = `/login?weiter=${encodeURIComponent(location.pathname + location.search)}`
  }
  if (!response.ok && daten.success === undefined) daten.success = false
  daten._status = response.status
  return daten
}

export function datum(iso) {
  if (!iso) return '–'
  const [j, m, t] = iso.slice(0, 10).split('-')
  return `${t}.${m}.${j}`
}

export function euro(betrag) {
  if (betrag === null || betrag === undefined) return '–'
  return betrag.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
}

export function zyklusText(monate) {
  const namen = { 1: 'monatlich', 2: 'alle 2 Monate', 3: 'vierteljährlich', 6: 'halbjährlich', 12: 'jährlich', 24: 'alle 24 Monate', 36: 'alle 36 Monate', 60: 'alle 60 Monate' }
  return namen[monate] || `alle ${monate} Monate`
}

export function monatsname(schluessel, lang = false) {
  const [j, m] = schluessel.split('-').map(Number)
  return new Date(j, m - 1, 1).toLocaleDateString('de-DE', lang ? { month: 'long', year: 'numeric' } : { month: 'short' })
}

// Zeitraum eines Berichts: "2026-11" → November 2026, "2026-q4" → 4. Quartal 2026, "2026" → Jahr 2026
export function zeitraumName(schluessel) {
  const [jahr, teil] = schluessel.split('-')
  if (!teil) return `Jahr ${jahr}`
  return teil.startsWith('q') ? `${teil[1]}. Quartal ${jahr}` : monatsname(schluessel, true)
}
