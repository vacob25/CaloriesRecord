-- Migrazione 019 (ADR-093): schede del coach importate da file JSON e mostrate in Palestra → Scheda del coach.
-- Il contenuto (testi, esercizi, settimane) è un dato personale: sta solo qui, per utente, con RLS, mai nel repo pubblico.
-- La forma del JSON la controlla l'app (zod, src/lib/coachProgram.ts) prima di salvarlo e a ogni lettura; il database
-- controlla solo che sia un oggetto e che non sia enorme. Una riga per blocco (Blocco 1, 2, …): reimportare lo stesso
-- blocco (stesso program_key) lo sostituisce.

begin;

create table public.coach_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Identificativo del blocco scritto nel file (campo "id"): serve a sostituire un blocco reimportato.
  program_key text not null check (program_key ~ '^[a-z0-9_-]{1,40}$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  -- Giorni locali Europe/Rome 'YYYY-MM-DD' (regola 6), copiati dal file per ordinare i blocchi senza leggere il JSON.
  start_date date not null,
  end_date date not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 262144),
  imported_at timestamptz not null default now(),
  constraint coach_programs_dates check (end_date >= start_date),
  unique (user_id, program_key)
);
create index coach_programs_user_idx on public.coach_programs (user_id, start_date desc);

alter table public.coach_programs enable row level security;
revoke all on table public.coach_programs from public, anon, authenticated;
grant select, insert, update, delete on table public.coach_programs to authenticated;

create policy "coach_programs_select_own" on public.coach_programs for select to authenticated using (user_id = (select auth.uid()));
create policy "coach_programs_insert_own" on public.coach_programs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "coach_programs_update_own" on public.coach_programs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "coach_programs_delete_own" on public.coach_programs for delete to authenticated using (user_id = (select auth.uid()));

commit;
