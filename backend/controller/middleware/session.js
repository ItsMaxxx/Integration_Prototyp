"use strict";

import session from "express-session";

// MemoryStore reicht für den Prototypen – nach einem Neustart muss man sich neu einloggen
export default session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    sameSite: "strict",
    httpOnly: true,
    // Über HTTPS nur verschlüsselt senden. „auto“ richtet sich nach der Anfrage; hinter Proxys braucht das TRUST_PROXY
    // und X-Forwarded-Proto (nginx reicht den Wert eines vorgeschalteten HTTPS-Proxys weiter).
    secure: "auto",
    maxAge: 1000 * 60 * 60 * 8, // ein Arbeitstag
  },
});
