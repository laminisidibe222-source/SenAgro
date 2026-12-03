-- ─── Récupération de compte ────────────────────────────────────
-- Additif : rien n'est supprimé, les comptes existants gardent leur mot de passe.
alter table public.users add column if not exists password_changed_at timestamptz not null default now();

create table if not exists public.password_resets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  ip_hash    text,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists password_resets_user_idx on public.password_resets (user_id, created_at desc);
create index if not exists password_resets_ip_idx on public.password_resets (ip_hash, created_at desc);
