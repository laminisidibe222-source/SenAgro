import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import AuthLayout, { AuthHeading } from "../components/AuthLayout";

const FIELD =
  "w-full rounded-xl border border-ink/8 bg-[#F4F1E8] py-3.5 pl-11 pr-4 text-[13.5px] text-ink placeholder-ink/45 outline-none transition-colors focus:border-gold-400/70 focus:bg-white";

/**
 * Page ouverte depuis l'e-mail. Le jeton ne vit que dans l'URL : il est envoyé
 * une seule fois, le serveur le consomme, puis on connecte directement.
 */
export default function Reset() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Le mot de passe doit contenir au moins 8 caractères.");
    if (password !== confirm) return setError("Les deux mots de passe ne sont pas identiques.");

    setLoading(true);
    const { data, error: err } = await apiFetch("/api/auth", {
      body: { action: "reset", token, password },
      requireAuth: false,
    });
    setLoading(false);
    if (err) return setError(err.message);

    // Le serveur renvoie une session neuve : on l'ouvre via le contexte, sinon
    // l'utilisateur atterrit sur /login alors qu'il vient de prouver son compte.
    const session = data?.session ?? data;
    const userEmail = session?.user?.email ?? data?.user?.email;
    if (!session?.access_token || !userEmail)
      return setError("Mot de passe enregistré, mais la session n'a pas pu s'ouvrir. Reconnectez-vous.");
    const { error: signErr } = await signIn(userEmail, password);
    if (signErr) return setError(signErr);
    navigate("/dashboard", { replace: true });
  };

  return (
    <AuthLayout panel="login">
      <AuthHeading
        title="Nouveau mot de passe."
        subtitle="Choisissez-le long plutôt que compliqué : 8 caractères minimum, et toutes vos sessions ouvertes seront fermées."
      />

      <div className="mt-5 flex gap-2 rounded-xl border border-gold-400/25 bg-gold-400/10 p-3 text-[11.5px] leading-relaxed text-ink/65">
        <KeyRound size={15} className="mt-0.5 shrink-0 text-accent" />
        <p>Ce lien ne sert qu'une fois. S'il est expiré, demandez-en un nouveau depuis la page de connexion.</p>
      </div>

      {!token && (
        <div className="mt-3 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700" role="alert">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          Lien incomplet : rouvrez le lien reçu par e-mail.
        </div>
      )}

      {error && (
        <div className="mt-3 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700" role="alert">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={submit} className="mt-5 space-y-3">
        <div className="relative">
          <label htmlFor="password" className="sr-only">Nouveau mot de passe</label>
          <Lock size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
          <input
            id="password"
            type={showPw ? "text" : "password"}
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nouveau mot de passe (8 caractères minimum)"
            className={`${FIELD} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-3.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink/40 hover:text-ink"
          >
            {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <div className="relative">
          <label htmlFor="confirm" className="sr-only">Confirmer le mot de passe</label>
          <Lock size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
          <input
            id="confirm"
            type={showPw ? "text" : "password"}
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Confirmer le mot de passe"
            className={FIELD}
          />
        </div>

        <button
          type="submit"
          disabled={loading || !token}
          className="btn-gold w-full justify-center !bg-gold-400 !bg-none !py-3.5 !text-[13.5px] !shadow-[0_10px_24px_-18px_rgba(180,138,24,0.9)] hover:!translate-y-0 hover:!scale-100 disabled:opacity-60"
        >
          {loading ? (
            <><Loader2 size={17} className="animate-spin" /> Enregistrement…</>
          ) : (
            <>Enregistrer et entrer <ArrowRight size={16} /></>
          )}
        </button>
      </form>

      <p className="mt-5 text-center">
        <Link to="/login" className="mono text-[9px] uppercase tracking-[0.2em] text-ink/30 hover:text-ink/60">
          ← Retour à la connexion
        </Link>
      </p>
    </AuthLayout>
  );
}
