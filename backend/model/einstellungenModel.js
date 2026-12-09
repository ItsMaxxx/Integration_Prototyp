"use strict";

import * as db from "./database.js";
import { VORWARNUNG_STANDARD_MONATE } from "../controller/lib/plan.js";

// Persönliche Vorwarnzeit in Monaten; ohne eigene Einstellung gilt der Standard von 9 Monaten.
// (Lesen und Speichern über die Einstellungsseite folgt mit AP14.)
export function vorwarnungMonate(benutzerId) {
  if (!benutzerId) return VORWARNUNG_STANDARD_MONATE;
  return db.getEinstellungen(benutzerId)?.vorwarnung_monate ?? VORWARNUNG_STANDARD_MONATE;
}

// Bequem für Routen: Vorwarnzeit der angemeldeten Person
export const vorwarnungFuer = (req) => vorwarnungMonate(req.session?.user?.id);
