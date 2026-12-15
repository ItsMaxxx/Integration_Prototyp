// Adressen: jede Ansicht hat eine Adresse aus Ebene, Modul, Unterseite und Kennung; Filter stehen als Parameter dahinter.
//   /rhein-main/frankfurt/mainzer-landstrasse/termine/vorschau?monate=6
//   /rhein-main/frankfurt/mainzer-landstrasse/maengel/offen/M-2026-0141
//   /rhein-main/frankfurt/mainzer-landstrasse/anlagen/az-0417
//   /einstellungen/vorwarnzeit
// Die Adresse ist die einzige Quelle für diesen Zustand; Seiten halten ihn nicht zusätzlich.

// Reiter und Unterseiten der Objektleitung
const MODULE_OBJEKT = [
  { id: 'uebersicht', titel: 'Übersicht', unterseiten: [['kennzahlen', 'Kennzahlen']] },
  {
    id: 'termine',
    titel: 'Termine',
    unterseiten: [['vorschau', 'Vorschau'], ['ueberfaellig', 'Überfällig'], ['beauftragung-offen', 'Beauftragung offen'], ['jahresplan', 'Jahresplan']],
  },
  {
    id: 'nachweise',
    titel: 'Nachweise',
    unterseiten: [['eingang', 'Eingang'], ['prueffaelle', 'Prüffälle'], ['protokolle', 'Alle Protokolle'], ['upload-seite', 'Upload-Seite für Betriebe']],
  },
  { id: 'maengel', titel: 'Mängel', unterseiten: [['offen', 'Offen'], ['freigabe', 'Warten auf Freigabe'], ['erledigt', 'Erledigt'], ['alle', 'Alle']] },
  { id: 'anlagen', titel: 'Anlagen', unterseiten: [['liste', 'Anlagenliste'], ['vergabe', 'Leistungen und Vergabe'], ['lv-import', 'LV einlesen']] },
  { id: 'berichte', titel: 'Berichte', unterseiten: [['rueckblick', 'Rückblick'], ['ausblick', 'Ausblick'], ['anlagenblatt', 'Anlagenblatt']] },
  { id: 'nachunternehmer', titel: 'Nachunternehmer', unterseiten: [['wer-macht-was', 'Wer macht was wo'], ['puenktlichkeit', 'Pünktlichkeit'], ['kontakte', 'Kontakte']] },
]

// Reiter der Bereichs- und Niederlassungsleitung: Summen statt einzelner Anlagen und Nachweise.
// nur: Modul gibt es nur für diese Leitung; niederlassung: abweichende Unterseiten der Niederlassung.
// Die Bereichsleitung filtert nach Objekt (?objekt=), die Niederlassung zusätzlich nach Bereich (?bereich=).
const MODULE_LEITUNG = [
  { id: 'uebersicht', titel: 'Übersicht', unterseiten: [['kennzahlen', 'Kennzahlen'], ['gewerke', 'Gewerke']] },
  { id: 'bereiche', titel: 'Bereiche', nur: 'niederlassung', unterseiten: [['vergleich', 'Vergleich'], ['entscheidungen', 'Entscheidungen'], ['objekte', 'Alle Objekte']] },
  { id: 'objekte', titel: 'Objekte', nur: 'bereich', unterseiten: [['vergleich', 'Vergleich'], ['objektleitungen', 'Objektleitungen'], ['anlegen', 'Objekt anlegen']] },
  { id: 'entscheidungen', titel: 'Entscheidungen', nur: 'bereich', unterseiten: [['offen', 'Wartet auf Sie'], ['erinnert', 'Schon erinnert']] },
  { id: 'termine', titel: 'Termine', unterseiten: [['vorschau', 'Vorschau'], ['ueberfaellig', 'Überfällig'], ['beauftragung-offen', 'Beauftragung offen']] },
  {
    id: 'maengel',
    titel: 'Mängel',
    unterseiten: [['nach-objekt', 'Nach Objekt'], ['freigabe', 'Warten auf Freigabe'], ['erheblich', 'Erhebliche Mängel']],
    niederlassung: [['nach-bereich', 'Nach Bereich'], ['erheblich', 'Erhebliche Mängel']],
  },
  { id: 'berichte', titel: 'Berichte', unterseiten: [['rueckblick', 'Rückblick'], ['ausblick', 'Ausblick']] },
  { id: 'nachunternehmer', titel: 'Nachunternehmer', unterseiten: [['wer-macht-was', 'Wer macht was wo'], ['puenktlichkeit', 'Pünktlichkeit'], ['kontakte', 'Kontakte']] },
]

const EINSTELLUNGEN = {
  id: 'einstellungen',
  titel: 'Einstellungen',
  unterseiten: [['vorwarnzeit', 'Vorwarnzeit'], ['benachrichtigungen', 'Benachrichtigungen'], ['startseite', 'Startseite'], ['ziele-und-grenzen', 'Ziele und Grenzen']],
}
// Ohne Benachrichtigungen: E-Mails gehen nur an Objektleitungen
const EINSTELLUNGEN_LEITUNG = {
  ...EINSTELLUNGEN,
  unterseiten: [['ziele-und-grenzen', 'Ziele und Grenzen'], ['vorwarnzeit', 'Vorwarnzeit'], ['startseite', 'Startseite']],
}

const MODUL_IDS = [...new Set([...MODULE_OBJEKT, ...MODULE_LEITUNG].map((m) => m.id))]

// leitung: Ebene der angemeldeten Leitung ('bereich' | 'niederlassung') oder false für die Objektleitung.
// Die Reiter hängen nur davon ab: Öffnet die Leitung ein Objekt, bleibt sie in ihren eigenen Reitern.
export const moduleFuer = (leitung) => (leitung ? MODULE_LEITUNG.filter((m) => !m.nur || m.nur === leitung) : MODULE_OBJEKT)
export const modulFuer = (id, leitung) =>
  id === 'einstellungen' ? (leitung ? EINSTELLUNGEN_LEITUNG : EINSTELLUNGEN) : moduleFuer(leitung).find((m) => m.id === id)
export const unterseitenFuer = (m, leitung) => (leitung && m[leitung]) || m.unterseiten

// Zerlegt einen Pfad. Ergebnis: { ebene, slugs, modul, unterseite, kennung, gueltig }
// ebene: start | objekt | anlage | niederlassung | bereich | einstellungen | hilfe
export function parseAdresse(pfad, leitung = false) {
  const s = pfad.split('/').filter(Boolean).map(decodeURIComponent)
  const pruefe = (a) => pruefeAdresse(a, leitung)
  if (s.length === 0) return { ebene: 'start', gueltig: true }
  if (s[0] === 'hilfe') return { ebene: 'hilfe', modul: 'hilfe', gueltig: s.length === 1 }
  if (s[0] === 'einstellungen') return pruefe({ ebene: 'einstellungen', modul: 'einstellungen', unterseite: s[1], extra: s.slice(2) })

  // Ebenen über dem Objekt: /niederlassung[/modul…] und /niederlassung/bereich[/modul…]
  if (s.length === 1 || MODUL_IDS.includes(s[1])) {
    return pruefe({ ebene: 'niederlassung', slugs: { niederlassung: s[0] }, modul: s[1] || 'uebersicht', unterseite: s[2], kennung: s[3], extra: s.slice(4) })
  }
  if (s.length === 2 || MODUL_IDS.includes(s[2])) {
    return pruefe({ ebene: 'bereich', slugs: { niederlassung: s[0], bereich: s[1] }, modul: s[2] || 'uebersicht', unterseite: s[3], kennung: s[4], extra: s.slice(5) })
  }

  const slugs = { niederlassung: s[0], bereich: s[1], objekt: s[2] }
  const rest = s.slice(3)
  // Die Leitung sieht ein Objekt nur als Objektblatt; es gehört zum Reiter „Objekte“ bzw. „Bereiche“
  if (leitung) {
    const modul = leitung === 'niederlassung' ? 'bereiche' : 'objekte'
    return { ebene: 'objekt', slugs, modul, unterseite: 'blatt', gueltig: rest.length === 0 || (rest.length === 1 && rest[0] === 'uebersicht') }
  }
  const anlagenSeiten = modulFuer('anlagen').unterseiten.map(([id]) => id)
  if (rest[0] === 'anlagen' && rest[1] && !anlagenSeiten.includes(rest[1])) {
    return { ebene: 'anlage', slugs: { ...slugs, anlage: rest[1] }, modul: 'anlagen', gueltig: rest.length === 2 }
  }
  return pruefe({ ebene: 'objekt', slugs, modul: rest[0] || 'uebersicht', unterseite: rest[1], kennung: rest[2], extra: rest.slice(3) })
}

// Setzt die Standard-Unterseite und prüft, ob Modul und Unterseite bekannt sind
function pruefeAdresse(a, leitung) {
  const m = modulFuer(a.modul, leitung)
  if (!m || a.extra?.length) return { ...a, gueltig: false }
  const unterseiten = unterseitenFuer(m, leitung)
  const unterseite = a.unterseite || unterseiten[0][0]
  const gueltig = unterseiten.some(([id]) => id === unterseite)
  // Kennungen gibt es bei Prüffällen (PR-…), Mängeln (M-…), Schritten des LV-Imports (schritt-2)
  // und Berichten (Zeitraum 2026-11, 2026-q4 oder 2026, Anlagenblatt az-0417)
  const kennungErlaubt =
    !a.kennung ||
    (a.modul === 'nachweise' && unterseite === 'prueffaelle') ||
    (a.modul === 'maengel' && !unterseite.startsWith('nach-')) ||
    (a.modul === 'berichte' && (unterseite === 'anlagenblatt' || /^\d{4}(-(0[1-9]|1[0-2]|q[1-4]))?$/.test(a.kennung))) ||
    (a.modul === 'anlagen' && unterseite === 'lv-import' && /^schritt-[123]$/.test(a.kennung))
  return { ...a, unterseite, gueltig: gueltig && kennungErlaubt }
}

// Baut eine Adresse. basis: Pfad der Ebene oder des Objekts; filter: Objekt mit Parametern
export function baueAdresse(basis, modulId, unterseite, kennung, filter) {
  const teile = [basis.replace(/^\/+|\/+$/g, ''), modulId, unterseite, kennung].filter(Boolean)
  const parameter = filter ? new URLSearchParams(Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== '')) : null
  const query = parameter && [...parameter].length ? `?${parameter}` : ''
  return '/' + teile.join('/') + query
}

// Adressen aus früheren Versionen und, bei der Leitung, Adressen anderer Oberflächen: gespeicherte und weitergeschickte
// Links sollen ankommen. Die Leitung bleibt auf ihrer Ebene; was darunter liegt, wird zum Filter:
//   Bereich:       /nl/b/objekt/termine      → /nl/b/termine?objekt=objekt
//   Niederlassung: /nl/b/maengel/erheblich   → /nl/maengel/erheblich?bereich=b
// Ergebnis: neue Adresse oder null, wenn der Pfad aktuell ist
export function alteAdresse(pfad, suche, heim, leitung) {
  if (/^\/meine-objekte(\/|$)/.test(pfad)) return heim + (pfad.slice('/meine-objekte'.length) || '/uebersicht') + suche
  if (pfad.includes('/berichte/monatsbericht')) return pfad.replace('/berichte/monatsbericht', '/berichte/rueckblick') + suche
  if (!leitung) return null

  const s = pfad.split('/').filter(Boolean)
  if (s.length === 0 || ['einstellungen', 'hilfe'].includes(s[0])) return null
  const tiefe = s.findIndex((teil) => MODUL_IDS.includes(teil))
  const ebenen = tiefe < 0 ? s : s.slice(0, tiefe)
  // Teile der eigenen Ebene im Pfad: Niederlassung 1, Bereich 2
  const eigene = leitung === 'niederlassung' ? 1 : 2
  if (ebenen.length < eigene || ebenen.length > 3) return null
  let [modul, unterseite, kennung] = tiefe < 0 ? [] : s.slice(tiefe)
  const filter = new URLSearchParams(suche)

  if (ebenen.length === 3) {
    // Objekt: das Objektblatt; was es dort nicht gibt, öffnet sich auf der eigenen Ebene, gefiltert auf das Objekt
    if (!modul || (modul === 'uebersicht' && !unterseite)) return null
    if (!['termine', 'maengel', 'berichte', 'nachunternehmer'].includes(modul)) return `/${ebenen.join('/')}/uebersicht`
    filter.set('objekt', ebenen[2])
  } else if (!modul && ebenen.length === eigene) {
    return null
  }
  if (eigene === 1 && ebenen.length > 1) filter.set('bereich', ebenen[1])
  const basis = `/${ebenen.slice(0, eigene).join('/')}`

  // Module, die es für die Leitung nicht oder nur auf der anderen Ebene gibt
  if (['nachweise', 'anlagen'].includes(modul)) return `${basis}/uebersicht`
  modul ||= 'uebersicht'
  if (modul === 'uebersicht' && ['objekte', 'entscheidungen', 'bereiche'].includes(unterseite)) [modul, unterseite, kennung] = [unterseite]
  if (eigene === 1 && modul === 'objekte') [modul, unterseite, kennung] = ['bereiche', 'objekte']
  if (eigene === 1 && modul === 'entscheidungen') [modul, unterseite, kennung] = ['uebersicht']
  if (eigene === 2 && modul === 'bereiche') [modul, unterseite, kennung] = ['objekte']
  const m = modulFuer(modul, leitung)
  if (!m) return null
  if (unterseite && !unterseitenFuer(m, leitung).some(([id]) => id === unterseite)) {
    // Ein einzelner Mangel öffnet sich in einer Liste, auch wenn er nicht dazugehört
    const mangel = modul === 'maengel' && kennung
    unterseite = mangel ? (eigene === 1 ? 'erheblich' : 'freigabe') : undefined
    kennung = mangel ? kennung : undefined
  }
  const ziel = baueAdresse(basis, modul, unterseite, kennung, Object.fromEntries(filter))
  return ziel === baueAdresse(pfad, null, null, null, Object.fromEntries(new URLSearchParams(suche))) ? null : ziel
}

// Hängt die Ebene der aktuellen Ansicht an einen API-Pfad (?objektId=… bzw. ?einheitId=…)
export function mitSicht(pfad, kontext) {
  if (!kontext.sicht) return pfad
  return `${pfad}${pfad.includes('?') ? '&' : '?'}${kontext.sicht}`
}
