import { Link } from 'react-router-dom'
import InfoTipp from './InfoTipp'
import './Kennzahl.css'

// Kachel mit einer Zahl. Mit `to` ist die ganze Kachel ein Link zur passenden Liste; `grafik` steht unter der Zahl
// (z. B. ein Bullet mit Ziel).
export default function Kennzahl({ titel, wert, einheit, hinweis, farbe, info, to, grafik }) {
  const inhalt = (
    <>
      <div className="kennzahl__titel">
        {titel}
        {info && <InfoTipp text={info} />}
      </div>
      <div className="kennzahl__wert">
        {wert}
        {einheit && <span className="kennzahl__einheit">{einheit}</span>}
      </div>
      {grafik}
      {hinweis && <div className="kennzahl__hinweis">{hinweis}</div>}
    </>
  )
  const klasse = `karte kennzahl ${farbe ? `kennzahl--${farbe}` : ''} ${to ? 'kennzahl--link' : ''}`
  return to ? <Link to={to} className={klasse}>{inhalt}</Link> : <div className={klasse}>{inhalt}</div>
}
