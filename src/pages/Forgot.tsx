import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Loader2, Mail } from "lucide-react";
import { apiFetch } from "../lib/api";
import AuthLayout, { AuthHeading } from "../components/AuthLayout";

const FIELD =
  "w-full rounded-xl border border-ink/8 bg-[#F4F1E8] py-3.5 pl-11 pr-4 text-[13.5px] text-ink placeholder-ink/45 outline-none transition-colors focus:border-gold-400/70 focus:bg-white";

/**
 * « Mot de passe oublié » — on ne dit jamais si l'adresse existe : la réponse
 * est la même dans les deux cas, sinon l'écran devient un annuaire de comptes.
 */
export default function Forgot() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error: err } = await apiFetch("/api/auth", {
      body: { action: "request_reset", email: email.trim().toLowerCase() },
      requireAuth: false,
    });
    setLoading(false);
    if (err) setError(err.message);
    else setSent(true);
  };

  return (
    <AuthLayout panel="login">
      <AuthHeading
        title={sent ? "Vérifiez votre boîte." : "Mot de passe oublié ?"}
        subtitle={
          sent
            ? "Si un compte existe pour cette adresse, un lien vient de partir. Il ne sert qu'une fois et expire dans 45 minutes."
            : "Entrez l'adresse de votre compte : nous vous envoyons un lien pour en choisir un nouveau."
        }
      />

      {error && (
        <div className="mt-5 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700" role="alert">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {sent ? (
        <div className="mt-6 space-y-3">
          <div className="flex gap-2.5 rounded-xl border border-leaf/25 bg-leaf/[0.08] p-3 text-[12px] leading-relaxed text-ink/70">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-leaf" />
            <p>
              Rien reçu après deux minutes ? Regardez les indésirables, puis vérifiez l'orthographe de
              l'adresse — <span className="font-semibold text-ink">{email.trim().toLowerCase()}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setSent(false); setError(""); }}
            className="w-full rounded-xl border border-ink/10 bg-white py-3 text-[13px] font-semibold text-ink transition-colors hover:border-gold-400/60"
          >
            Utiliser une autre adresse
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-3">
          <div className="relative">
            <label htmlFor="email" className="sr-only">Adresse e-mail</label>
            <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Adresse e-mail"
              className={FIELD}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-gold w-full justify-center !bg-gold-400 !bg-none !py-3.5 !text-[13.5px] !shadow-[0_10px_24px_-18px_rgba(180,138,24,0.9)] hover:!translate-y-0 hover:!scale-100 disabled:opacity-60"
          >
            {loading ? (
              <><Loader2 size={17} className="animate-spin" /> Envoi…</>
            ) : (
              <>Recevoir le lien <ArrowRight size={16} /></>
            )}
          </button>
        </form>
      )}

      <p className="mt-5 text-center">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink/55 hover:text-accent">
          <ArrowLeft size={13} /> Revenir à la connexion
        </Link>
      </p>
    </AuthLayout>
  );
}
