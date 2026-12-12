import { Link } from 'react-router-dom'

// Wer eine Adresse ohne Berechtigung öffnet, sieht diese Seite statt der Daten
export function KeinZugriff() {
  return (
    <div className="seite fehlerseite">
      <div className="karte">
        <h1>Kein Zugriff</h1>
        <p>Diese Ansicht gehört zu einer Ebene, für die Sie keine Berechtigung haben, z. B. die Übersicht eines Bereichs oder der Niederlassung.</p>
        <Link className="btn btn--primaer" to="/">Zu meiner Startseite</Link>
      </div>
    </div>
  )
}

export function NichtGefunden() {
  return (
    <div className="seite fehlerseite">
      <div className="karte">
        <h1>Nicht gefunden</h1>
        <p>Diese Adresse gibt es nicht. Vielleicht wurde das Objekt, die Anlage oder der Bericht gelöscht, oder der Link ist unvollständig.</p>
        <Link className="btn btn--primaer" to="/">Zu meiner Startseite</Link>
      </div>
    </div>
  )
}
