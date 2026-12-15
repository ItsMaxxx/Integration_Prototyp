"use strict";

import path from "path";

// Der Dateityp folgt aus der geprüften Endung, nie aus der Angabe des Absenders: Sonst ließe sich eine .txt als
// text/html hochladen, die beim Öffnen als Seite dieser Anwendung mit der Sitzung der Objektleitung läuft.
const TYPEN = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const dateiTyp = (pfad) => TYPEN[path.extname(String(pfad || "")).toLowerCase()] || "application/octet-stream";
