import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Ampel from '../components/Ampel'
import ZuordnungChip from '../components/ZuordnungChip'
import { BEGRIFFE } from '../begriffe'
import './Hilfe.css'

const INHALT = [
  ['ueberblick', 'Worum geht es?'],
  ['ablauf', 'Der Ablauf'],
  ['navigation', 'Reiter, Seitenleiste, Adressen'],
  ['module', 'Was in welchem Modul steht'],
  ['ampel', 'Ampel-Farben und Vorwarnzeit'],
  ['zuordnung', 'Wie werden Berichte zugeordnet?'],
  ['begriffe', 'Begriffe von A bis Z'],
  ['faq', 'Häufige Fragen'],
]

export default function Hilfe({ session }) {
  const { hash } = useLocation()
  const istObjektleitung = session.user?.rolle === 'objektleitung'

  // Sprungmarken (/hilfe#ampel) nach dem Rendern anspringen. Nichts zurückgeben: scrollTo liefert in neueren
  // Browsern ein Promise, das React sonst beim Verlassen der Seite als Aufräumfunktion aufruft.
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return
    }
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash])

  return (
    <div className="seite hilfe">
      <div className="seite__kopf">
        <div>
          <h1>Hilfe</h1>
          <p className="untertitel">Was PROOFM macht, wo Sie was finden und was die Begriffe bedeuten.</p>
        </div>
      </div>

      <div className="hilfe__raster">
        <nav className="karte hilfe__inhalt" aria-label="Inhalt der Hilfe">
          <div className="kennzahl__titel">Inhalt</div>
          <ol>
            {INHALT.map(([anker, titel]) => (
              <li key={anker}><a href={`#${anker}`}>{titel}</a></li>
            ))}
          </ol>
        </nav>

        <div className="hilfe__text">
          <Abschnitt id="ueberblick" titel="Worum geht es?">
            <p>
              Im technischen Facility Management steht im <strong>Leistungsverzeichnis (LV)</strong>, welche Anlagen wie oft
              gewartet oder geprüft werden müssen. Fehlt zur Frist der <em>Nachweis</em>, drohen Vertragsstrafen und
              Haftungsrisiken, auch wenn die Arbeit erledigt wurde.
            </p>
            <p>
              PROOFM liest das LV, legt <strong>Anlagen</strong> mit ihren Pflichten an (Wartung im Turnus, SV-Prüfung im
              Prüfintervall), erinnert rechtzeitig vor jeder Frist und ordnet eingehende Berichte automatisch der richtigen
              Pflicht zu.
            </p>
          </Abschnitt>

          {istObjektleitung ? <AblaufObjekt /> : <AblaufLeitung istBereich={session.user?.rolle === 'bereichsleitung'} />}

          <Abschnitt id="navigation" titel="Reiter, Seitenleiste, Adressen">
            <ul>
              <li><strong>Reiter oben</strong> sind die Module. Die Zahl am Reiter zeigt, wo etwas auf Sie wartet.</li>
              <li><strong>Seitenleiste links</strong> zeigt die Unterseiten des Moduls, von oben nach unten in der Reihenfolge der Arbeit.</li>
              <li>
                <strong>Brotkrumen</strong> unter den Reitern zeigen, wo Sie sind{istObjektleitung ? ': Ihr Objekt, dann die Anlage' : ': Ihre Ebene, dann das Objekt'}.
              </li>
              <li>
                <strong>Jede Ansicht hat eine Adresse</strong>, auch mit Filtern, z. B. <code>…/termine/vorschau?monate=6&amp;art=sv</code>.
                „Link kopieren“ kopiert sie zum Speichern oder Weiterschicken. Wer einen Link ohne Berechtigung öffnet, sieht „Kein Zugriff“.
              </li>
              <li>
                <strong>Drei Ebenen, drei Anmeldungen:</strong> Objektleitung, Bereichsleitung und Niederlassungsleitung haben je eine eigene
                Adresse und eigene Konten. Eine Objektleitung sieht genau ihr Objekt.
              </li>
              <li>Ihre <Link to="/einstellungen/startseite">Startseite</Link> nach der Anmeldung legen Sie in den Einstellungen fest.</li>
            </ul>
          </Abschnitt>

          {istObjektleitung ? <ModuleObjekt /> : <ModuleLeitung istBereich={session.user?.rolle === 'bereichsleitung'} />}

          <Abschnitt id="ampel" titel="Ampel-Farben und Vorwarnzeit">
            <table className="hilfe__tabelle">
              <tbody>
                <tr><td><Ampel farbe="gruen" /></td><td>Ein Bericht ist zugeordnet, die Pflicht ist erfüllt.</td></tr>
                <tr><td><Ampel farbe="gelb" /></td><td>Die Vorwarnzeit läuft und die Leistung ist noch nicht vergeben: jetzt beauftragen.</td></tr>
                <tr><td><Ampel farbe="rot" /></td><td>Die Frist ist abgelaufen und es fehlt ein Nachweis. Hier droht eine Vertragsstrafe.</td></tr>
                <tr><td><Ampel farbe="blau" /></td><td>Die Leistung ist vergeben (Firma oder Kostenstelle eingetragen), die Frist ist noch nicht erreicht.</td></tr>
                <tr><td><Ampel farbe="grau" /></td><td>In Zukunft: noch nicht vergeben, aber die Vorwarnzeit hat noch nicht begonnen. Es ist noch nichts zu tun.</td></tr>
              </tbody>
            </table>
            <p>{BEGRIFFE.vorwarnzeit.erklaerung} Eine eigene Vorwarnzeit einer Anlage geht vor, danach Ihre persönliche Einstellung.</p>
            <p className="leise">
              Die Frist ist immer der letzte Tag des Monats. Bei kürzerem Turnus als der Vorwarnzeit beginnt die Warnung mit der letzten
              planmäßigen Durchführung. SV-Prüfungen rechnen ihre nächste Frist ab dem tatsächlichen Prüfdatum.
            </p>
          </Abschnitt>

          <Abschnitt id="zuordnung" titel="Wie werden Berichte zugeordnet?">
            <p>PROOFM liest den Bericht und vergleicht ihn mit jedem offenen Termin des Objekts. Punkte gibt es für:</p>
            <ul>
              <li>die <strong>Equipment-Nr.</strong> der Anlage (stärkstes Merkmal), z. B. „AZ-0417“,</li>
              <li>die <strong>LV-Position</strong>, z. B. „Pos. 2.2“,</li>
              <li>passende <strong>Anlagenbegriffe</strong> einschließlich Abkürzungen, z. B. „BMA“ = „Brandmeldeanlage“,</li>
              <li>den <strong>Ort</strong>, z. B. „Nord“, und die <strong>Art</strong>: Wartungsbericht oder SV-Prüfbericht,</li>
              <li>die genannte <strong>Norm</strong> und die Nähe von Prüfdatum und Frist.</li>
            </ul>
            <p>
              Passt ein Termin sicher und deutlich besser als alle anderen, wird er sofort <ZuordnungChip zuordnung="auto" /> nachgewiesen.
              Sonst entsteht ein <ZuordnungChip zuordnung="pruefen" />-Fall: Sie sehen den Bericht, je Vorschlag die Gründe und
              entscheiden („Das ist …“, „Gilt für beide Anlagen“ oder „Erst bei der Firma nachfragen“). Danach ist er <ZuordnungChip zuordnung="manuell" />.
            </p>
            <p>
              Steht oben <span className="chip chip--gruen">KI aktiv</span>, liest zusätzlich die KI Claude die Dokumente, auch Scans und Fotos.
              Bei <span className="chip">Regelbasiert</span> arbeitet PROOFM nur mit festen Regeln; alles funktioniert in beiden Fällen.
            </p>
          </Abschnitt>

          <Abschnitt id="begriffe" titel="Begriffe von A bis Z">
            <dl className="hilfe__begriffe">
              <dt>Anlage</dt>
              <dd>Ein Gerät oder System im Objekt, z. B. ein Aufzug. Eine Anlage bündelt ihre Pflichten, z. B. Wartung und SV-Prüfung.</dd>
              {Object.values(BEGRIFFE)
                .sort((a, b) => a.name.localeCompare(b.name, 'de'))
                .map((b) => (
                  <div key={b.name} style={{ display: 'contents' }}>
                    <dt>{b.name}</dt>
                    <dd>{b.erklaerung}</dd>
                  </div>
                ))}
              <dt>Frist</dt>
              <dd>Der Tag, bis zu dem eine Pflicht nachgewiesen sein muss. Immer das Monatsende.</dd>
              <dt>LV (Leistungsverzeichnis)</dt>
              <dd>Der Vertragsteil, der alle geschuldeten Wartungen und Prüfungen mit Turnus und Preis auflistet.</dd>
            </dl>
          </Abschnitt>

          <Abschnitt id="faq" titel="Häufige Fragen">
            <Frage frage="Ein Bericht wurde falsch zugeordnet. Was nun?">
              In Nachweise › Alle Berichte (oder direkt nach dem Hochladen) auf „Zuordnung falsch“ klicken. Der Bericht wird ein Prüffall,
              dort wählen Sie den richtigen Termin.
            </Frage>
            <Frage frage="Ein Bericht gilt für zwei Anlagen, z. B. RLT Nord und Süd.">
              Im Prüffall „Gilt für beide Anlagen“ wählen. Beide Termine werden mit demselben Bericht grün.
            </Frage>
            <Frage frage="Warum ist eine Leistung gelb, obwohl die Frist noch Monate entfernt ist?">
              Weil sie noch nicht vergeben ist und ihre Vorwarnzeit läuft. Sobald eine Firma oder Kostenstelle eingetragen ist, ist sie nicht mehr gelb.
            </Frage>
            <Frage frage="Braucht eine externe Firma ein Konto?">
              Nein, aber einen eigenen Zugangscode. Sie bekommt den Link der Upload-Seite des Objekts und von der Objektleitung einen Code (Nachweise › Upload-Seite für Betriebe), den diese jederzeit erneuern oder sperren kann. Ohne gültigen Code nimmt die Seite nichts an; jeder Bericht trägt den Namen der Firma, deren Code verwendet wurde. Die Firma kann nur Berichte hochladen. Danach sieht sie eine Eingangsnummer und ob Prüfer, Prüfdatum, Unterschrift und bei Messungen das Messgerät gefunden wurden. Fehlt etwas, kann sie die Seite gleich nachreichen. PROOFM lehnt keinen Bericht ab.
            </Frage>
          </Abschnitt>
        </div>
      </div>
    </div>
  )
}

function AblaufObjekt() {
  return (
    <Abschnitt id="ablauf" titel="Der Ablauf in 5 Schritten">
      <ol>
        <li><strong>Objekt anlegen:</strong> Das macht die Bereichsleitung und weist es Ihnen zu.</li>
        <li><strong>LV einlesen:</strong> Anlagen › LV einlesen. Der Assistent zeigt einen Entwurf; erst „Übernehmen“ speichert Anlagen und Termine.</li>
        <li><strong>Vergeben:</strong> Anlagen › Leistungen und Vergabe. Je Leistung intern (Kostenstelle) oder extern (Firma). Vergebene Leistungen werden nie gelb.</li>
        <li><strong>Berichte hochladen:</strong> Nachweise › Eingang, über „Datei auswählen“ oder per Ziehen. Externe Firmen nutzen die Upload-Seite für Betriebe.</li>
        <li><strong>Im Blick behalten:</strong> Prüffälle entscheiden, gelbe Termine beauftragen, rote nachfordern, Mängel erledigen.</li>
      </ol>
    </Abschnitt>
  )
}

function ModuleObjekt() {
  return (
    <Abschnitt id="module" titel="Was in welchem Modul steht">
      <dl className="hilfe__begriffe">
        <dt>Übersicht</dt>
        <dd>Überfällig, Jetzt beauftragen, Bitte prüfen, Nachweisquote; Termine der nächsten 12 Monate als Diagramm, filterbar nach Leistung.</dd>
        <dt>Termine</dt>
        <dd>Vorschau für 3, 6, 9 oder 12 Monate, Überfällig, Beauftragung offen und der Jahresplan je Objekt mit Link zum Nachweis.</dd>
        <dt>Nachweise</dt>
        <dd>Eingang zum Hochladen mit Ergebnis-Karte, Prüffälle, alle Berichte und die Upload-Seite für Betriebe.</dd>
        <dt>Mängel</dt>
        <dd>
          Aus Berichten erkannte Defekte. Jeder läuft durch sieben Schritte: gemeldet, Angebot angefordert, Freigabe, beauftragt, behoben,
          Freimeldung, Nachprüfung. Liegt ein Angebot über der Freigabegrenze, muss die Bereichsleitung es freigeben.
        </dd>
        <dt>Anlagen</dt>
        <dd>Anlagenliste, Leistungen und Vergabe, LV einlesen. Die Anlagenseite zeigt Stammdaten, jede Pflicht mit eigener Vorwarnzeit sowie Nachweise und Mängel.</dd>
        <dt>Berichte</dt>
        <dd>Rückblick auf einen Monat, ein Quartal oder ein Jahr für den Auftraggeber, Ausblick auf anstehende Wartungen und SV-Prüfungen und das Anlagenblatt für den Ordner vor Ort. „Als PDF speichern“ öffnet den Druckdialog.</dd>
        <dt>Nachunternehmer</dt>
        <dd>Wer macht was wo: zu jeder Anlage die zuständige Firma mit Ansprechpartner. Dazu die Pünktlichkeit je Firma und ihre Kontakte.</dd>
      </dl>
    </Abschnitt>
  )
}

function AblaufLeitung({ istBereich }) {
  return (
    <Abschnitt id="ablauf" titel="So arbeiten Sie mit PROOFM">
      <ol>
        <li><strong>Überblick:</strong> Die Übersicht zeigt Nachweisquote, überfällige SV-Prüfungen und die Vergabe der nächsten 6 Monate.</li>
        {istBereich && <li><strong>Entscheiden:</strong> Unter „Entscheidungen“ geben Sie Angebote frei und erinnern die Objektleitung an Überfälliges.</li>}
        <li><strong>Nachsehen:</strong> Termine und Mängel stehen je Objekt in Summen. Mit dem Filter „Objekt“ sehen Sie genauer hin.</li>
        <li><strong>Berichten:</strong> Rückblick und Ausblick gibt es für alle Objekte zusammen oder für eines.</li>
        {istBereich && <li><strong>Objekte verwalten:</strong> Sie legen Objekte an und weisen sie einer Objektleitung zu. Das LV liest die Objektleitung ein.</li>}
      </ol>
      <p>Hochladen, zuordnen, beauftragen und Mängel bearbeiten kann nur die Objektleitung. Sie sehen den Stand, erinnern und geben frei.</p>
    </Abschnitt>
  )
}

function ModuleLeitung({ istBereich }) {
  return (
    <Abschnitt id="module" titel="Was in welchem Modul steht">
      {!istBereich && (
        <p>
          Sie sehen Summen je Bereich. Wählen Sie oben auf einer Seite einen Bereich, gelten alle Zahlen für ihn, aufgeteilt nach seinen
          Objekten; die Wahl bleibt beim Wechsel des Reiters erhalten. Freigeben, erinnern und Objekte zuweisen macht die Bereichsleitung.
        </p>
      )}
      <dl className="hilfe__begriffe">
        <dt>Übersicht</dt>
        <dd>Kennzahlen mit Verlauf{istBereich ? '' : ' je Bereich'} und die Matrix nach Gewerk: Wo hängt es?</dd>
        {istBereich ? (
          <>
            <dt>Objekte</dt>
            <dd>Alle Objekte im Vergleich, sortiert nach Handlungsbedarf. Ein Klick öffnet das Objektblatt. Dazu Objektleitungen zuweisen und Objekte anlegen.</dd>
            <dt>Entscheidungen</dt>
            <dd>Nur was PROOFM nach festen Regeln hochstuft: überfällige SV-Prüfungen, Angebote über der Freigabegrenze, lange offene Prüffälle. Die Grenzen ändern Sie unter <Link to="/einstellungen/ziele-und-grenzen">Ziele und Grenzen</Link>.</dd>
          </>
        ) : (
          <>
            <dt>Bereiche</dt>
            <dd>Die Bereiche nebeneinander und alle Objekte in einer Tabelle, sortiert nach Handlungsbedarf. Ein Klick auf ein Objekt öffnet seine Kennzahlen.</dd>
          </>
        )}
        <dt>Termine</dt>
        <dd>
          Vorschau je {istBereich ? 'Objekt' : 'Bereich'} und Monat, Überfälliges{istBereich ? ' mit „Objektleitung erinnern“' : ''} und was noch nicht beauftragt ist.
          Mit gewähltem Objekt sehen Sie seine Gewerke und Termine.
        </dd>
        <dt>Mängel</dt>
        <dd>{istBereich ? 'Summen je Objekt, Angebote zur Freigabe und erhebliche Mängel.' : 'Summen je Bereich und die erheblichen Mängel einzeln.'}</dd>
        <dt>Berichte</dt>
        <dd>
          Rückblick auf Monat, Quartal oder Jahr und Ausblick auf anstehende Wartungen und SV-Prüfungen, {istBereich ? 'für alle Objekte oder eines' : 'für die Niederlassung mit Summen je Bereich, für einen Bereich oder ein Objekt'}.
          „Als PDF speichern“ öffnet den Druckdialog.
        </dd>
        <dt>Nachunternehmer</dt>
        <dd>Wer macht was wo, zusammengefasst je Objekt und Gewerk, dazu die Pünktlichkeit je Firma und die Kontakte.</dd>
      </dl>
    </Abschnitt>
  )
}

function Abschnitt({ id, titel, children }) {
  return (
    <section id={id} className="karte hilfe__abschnitt">
      <h2>{titel}</h2>
      {children}
    </section>
  )
}

function Frage({ frage, children }) {
  return (
    <details className="hilfe__frage">
      <summary>{frage}</summary>
      <p>{children}</p>
    </details>
  )
}
