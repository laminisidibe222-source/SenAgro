// ─── Réinitialisation de mot de passe, partagée par tous les services ───
// Le jeton circule en clair une seule fois (dans l'e-mail) ; en base on ne
// garde que son SHA-256. Un jeton : usage unique, 45 minutes, et toute
// réinitialisation invalide les sessions ouvertes avant elle.
import crypto from "node:crypto";
import { query } from "./db.js";

export const RESET_TTL_MIN = 45;
const MAX_PER_USER_DAY = 5;
const MAX_PER_IP_HOUR = 8;
const COOLDOWN_SEC = 60;

export const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

export function newToken() {
  return crypto.randomBytes(32).toString("base64url");
}

/** Combien de demandes récentes pour cet utilisateur / cette IP ? */
export async function recentRequests(userId, ipHashValue) {
  const rows = await query(
    `select
       count(*) filter (where user_id = $1 and created_at > now() - interval '24 hours')::int as user_day,
       count(*) filter (where user_id = $1 and created_at > now() - interval '60 seconds')::int as user_minute,
       count(*) filter (where ip_hash is not null and ip_hash = $2 and created_at > now() - interval '1 hour')::int as ip_hour
     from public.password_resets`,
    [userId, ipHashValue],
  );
  return rows[0] ?? { user_day: 0, user_minute: 0, ip_hour: 0 };
}

export function limitReason({ user_day, user_minute, ip_hour }) {
  if (user_minute > 0) return "cooldown";
  if (user_day >= MAX_PER_USER_DAY) return "user_day";
  if (ip_hour >= MAX_PER_IP_HOUR) return "ip_hour";
  return null;
}

/** Crée un jeton et renvoie sa valeur claire (à mettre dans l'e-mail uniquement). */
export async function issueToken(userId, ipHashValue) {
  const token = newToken();
  await query(
    `insert into public.password_resets (user_id, token_hash, ip_hash, expires_at)
     values ($1, $2, $3, now() + ($4 || ' minutes')::interval)`,
    [userId, hashToken(token), ipHashValue, String(RESET_TTL_MIN)],
  );
  return token;
}

/** Consomme un jeton valide ; renvoie l'utilisateur ou null. */
export async function consumeToken(token) {
  const rows = await query(
    `update public.password_resets r
        set used_at = now()
      where r.token_hash = $1
        and r.used_at is null
        and r.expires_at > now()
        returning r.user_id`,
    [hashToken(token)],
  );
  const userId = rows[0]?.user_id ?? null;
  if (userId) {
    // Un jeton neuf rend caducs tous les autres encore ouverts.
    await query(
      `update public.password_resets set used_at = now()
        where user_id = $1 and used_at is null`,
      [userId],
    );
  }
  return userId;
}

/** Écrit le nouveau mot de passe et périme toutes les sessions antérieures. */
export async function storePassword(userId, passwordHash) {
  await query(
    "update public.users set password_hash = $2, password_changed_at = now() where id = $1",
    [userId, passwordHash],
  );
}
