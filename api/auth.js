// /api/auth — app-level auth (Neon + JWT, FR UI on the client).
// POST { action: "signup" | "signin" | "me", ...fields }
import { query } from "./_lib/db.js";
import { sendMail, ipHash } from "./_lib/mail.js";
import { issueToken, consumeToken, storePassword, recentRequests, limitReason, RESET_TTL_MIN } from "./_lib/reset.js";
import {
  hashPassword,
  verifyPassword,
  findUserByEmail,
  findUserById,
  sessionPayload,
  requireAuth,
} from "./_lib/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LEN = 8;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Méthode non autorisée." });
  }
  if (!process.env.DATABASE_URL) {
    return res.status(503).json({ error: "DATABASE_URL n'est pas encore configuré côté serveur." });
  }
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ error: "JWT_SECRET n'est pas encore configuré côté serveur." });
  }

  const body = req.body ?? {};
  const action = String(body.action ?? "").trim().toLowerCase();

  switch (action) {
    case "signup": {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const name = String(body.name ?? "").trim();

      if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Adresse e-mail invalide." });
      if (password.length < MIN_PASSWORD_LEN)
        return res.status(400).json({ error: "Le mot de passe doit contenir au moins 8 caractères." });

      const existing = await findUserByEmail(email);
      if (existing) return res.status(409).json({ error: "Un compte existe déjà pour cet e-mail." });

      const passwordHash = await hashPassword(password);
      const rows = await query(
        "insert into public.users (email, password_hash, name) values ($1, $2, $3) returning id, email, name",
        [email, passwordHash, name || null]
      );
      const user = rows[0];
      if (!user?.id) return res.status(500).json({ error: "Échec de la création du compte." });
      return res.status(200).json(sessionPayload(user));
    }

    case "signin": {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (!EMAIL_RE.test(email) || !password)
        return res.status(400).json({ error: "E-mail et mot de passe requis." });

      const user = await findUserByEmail(email);
      const ok = user ? await verifyPassword(password, user.password_hash) : false;
      if (!user || !ok) return res.status(401).json({ error: "E-mail ou mot de passe incorrect." });
      return res.status(200).json(sessionPayload(user));
    }

    case "request_reset": {
      // Réponse toujours identique (200) : on ne dit jamais si l'adresse existe.
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Adresse e-mail invalide." });

      const generic = { ok: true, message: "Si un compte existe pour cette adresse, le lien vient de partir." };
      const user = await findUserByEmail(email);
      if (!user) return res.status(200).json(generic);

      const ip = ipHash(req);
      const recent = await recentRequests(user.id, ip);
      const why = limitReason(recent);
      if (why) {
        console.info(`[reset] demande limitée (${why}) pour user=${user.id}`);
        return res.status(200).json(generic);
      }

      const token = await issueToken(user.id, ip);
      const base = (process.env.APP_URL ?? `https://${req.headers.host ?? "senagro.vercel.app"}`).replace(/\/+$/, "");
      const link = `${base}/#/reset?token=${encodeURIComponent(token)}`;

      const text = [
        "Bonjour,",
        "",
        "Quelqu'un a demandé à réinitialiser le mot de passe de votre compte SenAgro.",
        `Ouvrez ce lien dans les ${RESET_TTL_MIN} minutes :`,
        link,
        "",
        "Le lien ne sert qu'une fois. Si vous n'êtes pas à l'origine de la demande, ignorez cet e-mail :",
        "votre mot de passe actuel reste valable.",
        "",
        "— SenAgro",
      ].join("\n");

      const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:28px 16px;background:#FAF8F2;font-family:Inter,Arial,sans-serif;color:#1B1813">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid rgba(27,24,19,.10);border-radius:18px;overflow:hidden">
    <tr><td style="padding:22px 26px 0">
      <p style="margin:0;font:600 11px/1 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.18em;text-transform:uppercase;color:#c89211">SenAgro</p>
      <h1 style="margin:10px 0 0;font:700 23px/1.2 Georgia,serif">Réinitialiser votre mot de passe</h1>
    </td></tr>
    <tr><td style="padding:14px 26px 0;font-size:14px;line-height:1.6;color:rgba(27,24,19,.72)">
      <p style="margin:0 0 12px">Quelqu'un a demandé un nouveau mot de passe pour ce compte. Le lien ci-dessous ne sert qu'une fois et expire dans <strong>${RESET_TTL_MIN} minutes</strong>.</p>
      <p style="margin:18px 0">
        <a href="${link}" style="display:inline-block;background:#F5C544;color:#241a05;text-decoration:none;font-weight:700;font-size:14px;padding:13px 20px;border-radius:12px">Choisir un nouveau mot de passe</a>
      </p>
      <p style="margin:0 0 6px;font-size:12px;color:rgba(27,24,19,.5)">Si le bouton ne s'ouvre pas, copiez ce lien :</p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#7f5539">${link}</p>
      <p style="margin:18px 0 0;font-size:12.5px;color:rgba(27,24,19,.55)">Vous n'avez rien demandé ? Ignorez cet e-mail : votre mot de passe actuel reste valable et votre compte n'est pas modifié.</p>
    </td></tr>
    <tr><td style="padding:20px 26px 24px;font-size:11px;color:rgba(27,24,19,.4)">SenAgro · aucune donnée de votre exploitation n'est incluse dans ce message.</td></tr>
  </table>
</body></html>`;

      try {
        await sendMail({ to: email, subject: "Réinitialiser votre mot de passe SenAgro", text, html });
      } catch (err) {
        // On ne révèle rien au client, mais on le voit côté serveur.
        console.error(`[reset] envoi impossible pour user=${user.id} :`, String(err).slice(0, 200));
      }
      return res.status(200).json(generic);
    }

    case "reset": {
      const token = String(body.token ?? "").trim();
      const password = String(body.password ?? "");
      if (!token) return res.status(400).json({ error: "Lien incomplet. Rouvrez le lien reçu par e-mail." });
      if (password.length < MIN_PASSWORD_LEN)
        return res.status(400).json({ error: "Le mot de passe doit contenir au moins 8 caractères." });

      const userId = await consumeToken(token);
      if (!userId)
        return res.status(400).json({ error: "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau." });

      await storePassword(userId, await hashPassword(password));
      const user = await findUserById(userId);
      if (!user) return res.status(400).json({ error: "Compte introuvable." });

      // Alerte : si ce n'était pas vous, vous le saurez tout de suite.
      try {
        await sendMail({
          to: user.email,
          subject: "Votre mot de passe SenAgro vient d'être modifié",
          text:
            "Votre mot de passe SenAgro vient d'être modifié. Toutes les autres sessions ont été fermées.\n\n" +
            "Si ce n'est pas vous, répondez à cet e-mail immédiatement — et changez à nouveau votre mot de passe.",
          html: `<p style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.6;color:#1B1813">Votre mot de passe SenAgro vient d'être modifié. <strong>Toutes les autres sessions ont été fermées.</strong></p><p style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.6;color:rgba(27,24,19,.7)">Si ce n'est pas vous, répondez à cet e-mail immédiatement.</p>`,
        });
      } catch {
        /* l'alerte ne doit jamais bloquer la réinitialisation */
      }

      return res.status(200).json(sessionPayload(user));
    }

    case "me": {
      const auth = await requireAuth(req);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
      const user = await findUserById(auth.user.id);
      if (!user) return res.status(404).json({ error: "Compte introuvable." });
      return res.status(200).json({ user: { id: user.id, email: user.email, name: user.name ?? "" } });
    }

    default:
      return res.status(400).json({ error: `Action d'authentification inconnue : "${action}".` });
  }
}
