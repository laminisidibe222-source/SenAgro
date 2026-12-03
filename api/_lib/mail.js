// ─── Envoi d'e-mails transactionnels (aucune dépendance obligatoire) ───
// Un seul point d'entrée : sendMail({ to, subject, text, html }).
// Le transport se choisit tout seul d'après l'environnement, dans cet ordre :
//
//   RESEND_API_KEY  → API Resend   (nécessite un domaine vérifié pour écrire à
//                                    quelqu'un d'autre que vous)
//   BREVO_API_KEY   → API Brevo    (accepte un simple expéditeur vérifié,
//                                    donc utilisable sans domaine)
//   SMTP_URL        → SMTP classique (Gmail + mot de passe d'application, etc.)
//   sinon           → console : l'e-mail est écrit dans les logs, rien n'est
//                     envoyé. C'est le mode local, et le seul qui ne demande
//                     aucun compte.
//
// MAIL_FROM est obligatoire pour Resend/Brevo/SMTP, du type
// "SenAgro <bonjour@exemple.com>".
import crypto from "node:crypto";

const FROM = () => process.env.MAIL_FROM ?? "SenAgro <onboarding@resend.dev>";

export function mailTransport() {
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.BREVO_API_KEY) return "brevo";
  if (process.env.SMTP_URL) return "smtp";
  return "console";
}

/** Vrai si l'app peut réellement remettre un e-mail à un inconnu. */
export function canSendMail() {
  return mailTransport() !== "console";
}

async function viaResend({ to, subject, text, html }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: FROM(), to: [to], subject, text, html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status} : ${(await res.text()).slice(0, 200)}`);
}

async function viaBrevo({ to, subject, text, html }) {
  const from = FROM();
  const m = /^(.*)<(.+)>$/.exec(from);
  const sender = m ? { name: m[1].trim().replace(/^"|"$/g, ""), email: m[2].trim() } : { email: from };
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status} : ${(await res.text()).slice(0, 200)}`);
}

async function viaSmtp({ to, subject, text, html }) {
  const { default: nodemailer } = await import("nodemailer");
  const transport = nodemailer.createTransport(process.env.SMTP_URL);
  await transport.sendMail({ from: FROM(), to, subject, text, html });
}

export async function sendMail(message) {
  const transport = mailTransport();
  if (transport === "resend") return viaResend(message);
  if (transport === "brevo") return viaBrevo(message);
  if (transport === "smtp") return viaSmtp(message);
  // console : on n'écrit que l'essentiel, jamais de secret
  console.info(
    `[mail:console] to=${message.to} subject=${JSON.stringify(message.subject)}\n${message.text ?? ""}`,
  );
}

/** Empreinte d'IP, salée avec le secret du serveur : jamais d'IP en clair en base. */
export function ipHash(req) {
  const raw =
    (req.headers["x-forwarded-for"] ?? "").toString().split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";
  return crypto.createHash("sha256").update(`${raw}:${process.env.JWT_SECRET ?? ""}`).digest("hex").slice(0, 32);
}
