import { ZUORDNUNG } from '../begriffe'

// Ergebnis der Zuordnung eines Berichts als Chip
export default function ZuordnungChip({ zuordnung }) {
  const [klasse, text] = ZUORDNUNG[zuordnung] || ZUORDNUNG.offen
  return <span className={`chip ${klasse}`}>{text}</span>
}
