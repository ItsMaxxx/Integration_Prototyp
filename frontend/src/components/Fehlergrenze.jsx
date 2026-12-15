import { Component } from 'react'

// Fängt Fehler beim Anzeigen einer Seite ab. Ohne sie bliebe der ganze Bildschirm leer, auch die Navigation.
// Mit einem neuen key (andere Adresse) versucht es die nächste Seite wieder.
export default class Fehlergrenze extends Component {
  state = { fehler: null }

  static getDerivedStateFromError(fehler) {
    return { fehler }
  }

  render() {
    if (!this.state.fehler) return this.props.children
    return (
      <div className="seite fehlerseite">
        <div className="karte">
          <h1>Diese Seite lässt sich gerade nicht anzeigen</h1>
          <p>Oft hilft neu laden, zum Beispiel wenn PROOFM gerade aktualisiert wurde. Ihre gespeicherten Daten sind nicht betroffen.</p>
          <button className="btn btn--primaer" onClick={() => location.reload()}>Neu laden</button>
          <p className="leise">Technische Meldung: {this.state.fehler.message}</p>
        </div>
      </div>
    )
  }
}
