import { useRef, useState } from 'react'
import './UploadZone.css'

// Upload-Feld mit sichtbarer Schaltfläche „Datei auswählen“ und Drag-and-drop (Befund aus Test 2: Klick statt Ziehen)
export default function UploadZone({ onDateien, accept, mehrere = false, text, hinweis, deaktiviert = false }) {
  const input = useRef(null)
  const [aktiv, setAktiv] = useState(false)

  function uebergeben(liste) {
    const dateien = Array.from(liste || [])
    if (dateien.length > 0 && !deaktiviert) onDateien(mehrere ? dateien : [dateien[0]])
  }

  return (
    <div
      className={`upload-zone ${aktiv ? 'upload-zone--aktiv' : ''} ${deaktiviert ? 'upload-zone--aus' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setAktiv(true) }}
      onDragLeave={() => setAktiv(false)}
      onDrop={(e) => { e.preventDefault(); setAktiv(false); uebergeben(e.dataTransfer.files) }}
    >
      <button type="button" className="btn btn--primaer btn--gross" disabled={deaktiviert} onClick={() => input.current?.click()}>
        {mehrere ? 'Dateien auswählen' : 'Datei auswählen'}
      </button>
      <div>{text || `oder hierher ziehen${mehrere ? ' · mehrere Dateien möglich' : ''}`}</div>
      <div className="leise">{hinweis || accept}</div>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={mehrere}
        onChange={(e) => { uebergeben(e.target.files); e.target.value = '' }}
      />
    </div>
  )
}
