"use strict";

// Drei getrennte Oberflächen, je eine Subdomain mit eigener Anmeldung: objekt.…, bereich.… und niederlassung.…
// Die Subdomain legt fest, mit welcher Rolle man sich anmeldet. Das Session-Cookie gilt nur für die eigene Subdomain,
// deshalb gibt es keinen Wechsel zwischen den Ebenen.
const ROLLEN = { objekt: "objektleitung", bereich: "bereichsleitung", niederlassung: "niederlassungsleitung" };

// "objekt.localhost" → { id: "objekt", rolle: "objektleitung" }; null = Adresse ohne Ebene (Wegweiser, Upload-Seite)
// Hostname aus dem Kopf Host (nginx und der Vite-Proxy reichen ihn unverändert weiter), ohne Port. Bewusst nicht
// req.hostname: Das liest bei „trust proxy“ X-Forwarded-Host, und den kann der Browser selbst setzen.
export const hostVon = (req) => String(req.get("host") || "").replace(/:\d+$/, "").toLowerCase();

export function oberflaecheVon(hostname) {
  const [id, ...rest] = String(hostname || "").toLowerCase().split(".");
  return rest.length > 0 && Object.hasOwn(ROLLEN, id) ? { id, rolle: ROLLEN[id] } : null;
}
