import './Ampel.css'

const LABEL = {
  gruen: 'nachgewiesen',
  gelb: 'jetzt beauftragen',
  rot: 'überfällig',
  blau: 'beauftragt',
  grau: 'in Zukunft',
}

// Erläuterung im Tooltip
const TITEL = {
  gruen: 'Nachweis liegt vor',
  gelb: 'Vorwarnzeit läuft, Leistung noch nicht vergeben',
  rot: 'Frist abgelaufen, Nachweis fehlt',
  blau: 'Leistung ist vergeben, Frist noch nicht erreicht',
  grau: 'Nicht vergeben, die Vorwarnzeit hat noch nicht begonnen',
}

// Ampel-Badge: Farbe kommt fertig berechnet vom Backend. titel ergänzt den Tooltip (z. B. „beauftragen ab …“).
export default function Ampel({ farbe, text, titel, nurPunkt = false }) {
  return (
    <span className={`ampel ampel--${farbe}`} title={titel ?? TITEL[farbe]}>
      <span className="ampel__punkt" />
      {!nurPunkt && <span>{text ?? LABEL[farbe]}</span>}
    </span>
  )
}
