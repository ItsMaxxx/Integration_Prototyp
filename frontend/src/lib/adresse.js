// Adressen: jede Ansicht hat eine Adresse aus Ebene, Modul, Unterseite und Kennung; Filter stehen als Parameter dahinter.
//   /meine-objekte/termine/vorschau?monate=6
//   /rhein-main/frankfurt/mainzer-landstrasse/maengel/offen/M-2026-0141
//   /rhein-main/frankfurt/mainzer-landstrasse/anlagen/az-0417
//   /einstellungen/vorwarnzeit
// Die Adresse ist die einzige Quelle für diesen Zustand; Seiten halten ihn nicht zusätzlich.

const NU_LEITUNG = [['puenktlichkeit', 'Pünktlichkeit'], ['wer-macht-was', 'Wer macht was wo'], ['kontakte', 'Kontakte']]

// unterseiten gelten für Objekt und „Meine Objekte“; je Ebene kann es abweichende geben (unterseitenFuer)
export const MODULE = [
  {
    id: 'uebersicht',
    titel: 'Übersicht',
    unterseiten: [['kennzahlen', 'Kennzahlen']],
    niederlassung: [['kennzahlen', 'Kennzahlen'], ['bereiche', 'Bereiche'], ['gewerke', 'Gewerke']],
    bereich: [['kennzahlen', 'Kennzahlen'], ['objekte', 'Objekte'], ['entscheidungen', 'Entscheidungen']],
  },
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
  {
    id: 'berichte',
    titel: 'Berichte',
    unterseiten: [['monatsbericht', 'Monatsbericht'], ['anlagenblatt', 'Anlagenblatt']],
  },
  {
    id: 'nachunternehmer',
    titel: 'Nachunternehmer',
    unterseiten: [['kontakte', 'Kontakte'], ['wer-macht-was', 'Wer macht was wo'], ['puenktlichkeit', 'Pünktlichkeit']],
    niederlassung: NU_LEITUNG,
    bereich: NU_LEITUNG,
  },
]

export const EINSTELLUNGEN = {
  id: 'einstellungen',
  titel: 'Einstellungen',
  unterseiten: [['vorwarnzeit', 'Vorwarnzeit'], ['benachrichtigungen', 'Benachrichtigungen'], ['startseite', 'Startseite'], ['ziele-und-grenzen', 'Ziele und Grenzen']],
}

const MODUL_IDS = MODULE.map((m) => m.id)
export const modul = (id) => (id === 'einstellungen' ? EINSTELLUNGEN : MODULE.find((m) => m.id === id))
export const unterseitenFuer = (m, ebene) => m[ebene] || m.unterseiten

// Zerlegt einen Pfad. Ergebnis: { ebene, slugs, modul, unterseite, kennung, gueltig }
// ebene: start | meine | objekt | anlage | niederlassung | bereich | einstellungen | hilfe
export function parseAdresse(pfad) {
  const s = pfad.split('/').filter(Boolean).map(decodeURIComponent)
  if (s.length === 0) return { ebene: 'start', gueltig: true }
  if (s[0] === 'hilfe') return { ebene: 'hilfe', modul: 'hilfe', gueltig: s.length === 1 }
  if (s[0] === 'einstellungen') return pruefe({ ebene: 'einstellungen', modul: 'einstellungen', unterseite: s[1], extra: s.slice(2) })
  if (s[0] === 'meine-objekte') return pruefe({ ebene: 'meine', modul: s[1] || 'uebersicht', unterseite: s[2], kennung: s[3], extra: s.slice(4) })

  // Ebenen über dem Objekt: /niederlassung[/modul…] und /niederlassung/bereich[/modul…]
  if (s.length === 1 || MODUL_IDS.includes(s[1])) {
    return pruefe({ ebene: 'niederlassung', slugs: { niederlassung: s[0] }, modul: s[1] || 'uebersicht', unterseite: s[2], kennung: s[3], extra: s.slice(4) })
  }
  if (s.length === 2 || MODUL_IDS.includes(s[2])) {
    return pruefe({ ebene: 'bereich', slugs: { niederlassung: s[0], bereich: s[1] }, modul: s[2] || 'uebersicht', unterseite: s[3], kennung: s[4], extra: s.slice(5) })
  }

  const slugs = { niederlassung: s[0], bereich: s[1], objekt: s[2] }
  const rest = s.slice(3)
  const anlagenSeiten = modul('anlagen').unterseiten.map(([id]) => id)
  if (rest[0] === 'anlagen' && rest[1] && !anlagenSeiten.includes(rest[1])) {
    return { ebene: 'anlage', slugs: { ...slugs, anlage: rest[1] }, modul: 'anlagen', gueltig: rest.length === 2 }
  }
  return pruefe({ ebene: 'objekt', slugs, modul: rest[0] || 'uebersicht', unterseite: rest[1], kennung: rest[2], extra: rest.slice(3) })
}

// Setzt die Standard-Unterseite und prüft, ob Modul und Unterseite bekannt sind
function pruefe(a) {
  const m = modul(a.modul)
  if (!m || a.extra?.length) return { ...a, gueltig: false }
  const unterseiten = unterseitenFuer(m, a.ebene)
  const unterseite = a.unterseite || unterseiten[0][0]
  const gueltig = unterseiten.some(([id]) => id === unterseite)
  // Kennungen gibt es bei Prüffällen (PR-…), Mängeln (M-…), Schritten des LV-Imports (schritt-2)
  // und Berichten (Monatsbericht 2026-11, Anlagenblatt az-0417)
  const kennungErlaubt =
    !a.kennung ||
    (a.modul === 'nachweise' && unterseite === 'prueffaelle') ||
    a.modul === 'maengel' ||
    (a.modul === 'berichte' && (unterseite === 'monatsbericht' ? /^\d{4}-(0[1-9]|1[0-2])$/.test(a.kennung) : unterseite === 'anlagenblatt')) ||
    (a.modul === 'anlagen' && unterseite === 'lv-import' && /^schritt-[123]$/.test(a.kennung))
  return { ...a, unterseite, gueltig: gueltig && kennungErlaubt }
}

// Baut eine Adresse. basis: '/meine-objekte' oder der Pfad eines Objekts; filter: Objekt mit Parametern
export function baueAdresse(basis, modulId, unterseite, kennung, filter) {
  const teile = [basis.replace(/^\/+|\/+$/g, ''), modulId, unterseite, kennung].filter(Boolean)
  const parameter = filter ? new URLSearchParams(Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== '')) : null
  const query = parameter && [...parameter].length ? `?${parameter}` : ''
  return '/' + teile.join('/') + query
}

export const MEINE = '/meine-objekte'

// Hängt die Ebene der aktuellen Ansicht an einen API-Pfad (?objektId=… bzw. ?einheitId=…)
export function mitSicht(pfad, kontext) {
  if (!kontext.sicht) return pfad
  return `${pfad}${pfad.includes('?') ? '&' : '?'}${kontext.sicht}`
}
