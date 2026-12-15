import { Link } from 'react-router-dom'

// Wer eine Adresse ohne Berechtigung öffnet, sieht diese Seite statt der Daten
export function KeinZugriff({ heim }) {
  return (
    <div className="seite fehlerseite">
      <div className="karte">
        <h1>Kein Zugriff</h1>
        <p>Diese Ansicht gehört nicht zu Ihrer Ebene, z. B. ein anderes Objekt oder die Übersicht eines Bereichs.</p>
        <Link className="btn btn--primaer" to={`${heim}/uebersicht`}>Zu meiner Übersicht</Link>
      </div>
    </div>
  )
}

export function NichtGefunden({ heim }) {
  return (
    <div className="seite fehlerseite">
      <div className="karte">
        <h1>Nicht gefunden</h1>
        <p>Diese Adresse gibt es nicht. Vielleicht wurde das Objekt, die Anlage oder der Bericht gelöscht, oder der Link ist unvollständig.</p>
        <Link className="btn btn--primaer" to={`${heim}/uebersicht`}>Zu meiner Übersicht</Link>
      </div>
    </div>
  )
}

// Objektleitung, der die Bereichsleitung noch kein Objekt zugewiesen hat
export function KeinObjekt() {
  return (
    <div className="seite fehlerseite">
      <div className="karte">
        <h1>Noch kein Objekt zugewiesen</h1>
        <p>Objekte legt die Bereichsleitung an und weist sie einer Objektleitung zu. Sobald das geschehen ist, sehen Sie Ihr Objekt nach der nächsten Anmeldung hier.</p>
      </div>
    </div>
  )
}
