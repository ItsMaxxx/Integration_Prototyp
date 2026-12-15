"use strict";

import nodemailer from "nodemailer";
import { styleText } from "node:util";

// Optionaler Mailversand, wie die KI-Unterstützung: Ohne SMTP_HOST läuft alles weiter, Mails stehen dann nur im Log.
// Versendet wird ausschließlich an angemeldete Personen, nie an Adressen aus der öffentlichen Upload-Seite.

let transport = null;

export const istAktiv = () => Boolean(process.env.SMTP_HOST?.trim());

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

// Links in Mails brauchen die öffentliche Adresse der Anwendung (BASIS_URL ohne Subdomain).
// Alle Mails gehen an Objektleitungen, deshalb führen die Links zu deren Oberfläche: http://objekt.…
export const link = (pfad) => `${(process.env.BASIS_URL || "http://localhost:8080").replace(/\/+$/, "").replace("://", "://objekt.")}${pfad}`;

// Ergebnis: true = verschickt. false = kein Mailversand eingerichtet oder Fehler; der Aufrufer versucht es später erneut.
export async function sende({ an, betreff, text }) {
  if (!istAktiv()) {
    console.log(styleText("cyan", `E-Mail (nur Log, SMTP_HOST nicht gesetzt) an ${an.name}: ${betreff}`));
    return false;
  }
  try {
    await getTransport().sendMail({ from: process.env.MAIL_VON || process.env.SMTP_USER, to: { name: an.name, address: an.email }, subject: betreff, text });
    console.log(styleText("green", `E-Mail an ${an.name}: ${betreff}`));
    return true;
  } catch (err) {
    console.error(styleText("red", `E-Mail an ${an.name} fehlgeschlagen: ${err.message}`));
    return false;
  }
}
