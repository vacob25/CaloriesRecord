-- Migrazione 020 (ADR-094): check-in settimanali della scheda del coach, storico delle misure del corpo e spunte dei video.
-- Tutte personali (user_id, RLS a 4 policy). Sono dati sulla salute: stanno solo qui, per utente, mai nel repo pubblico.
-- Le righe non hanno chiave esterna verso `coach_programs`: eliminare o reimportare una scheda non cancella lo storico dei check-in
-- (il blocco si ritrova dal suo `program_key`).

begin;

-- Un check-in per settimana del blocco: salvarlo di nuovo lo sostituisce (unico user_id, program_key, week).
-- Tutti i campi sono facoltativi: si può compilare un po' alla volta. I limiti dell'app sono più stretti, questi sono di sicurezza.
create table public.coach_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_key text not null check (program_key ~ '^[a-z0-9_-]{1,40}$'),
  week smallint not null check (week between 1 and 52),
  -- Media del peso a digiuno della settimana (precompilata dalle pesate di Peso, modificabile).
  avg_weight_kg numeric(4, 1) check (avg_weight_kg is null or avg_weight_kg between 20 and 400),
  energy smallint check (energy is null or energy between 1 and 5),
  sleep_hours numeric(3, 1) check (sleep_hours is null or sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality is null or sleep_quality between 1 and 5),
  pain_where text check (pain_where is null or char_length(pain_where) <= 100),
  pain_level smallint check (pain_level is null or pain_level between 0 and 10),
  -- Performance rispetto alla settimana prima: su, uguale, giù (↑ = ↓).
  performance text check (performance is null or performance in ('up', 'same', 'down')),
  fatigue smallint check (fatigue is null or fatigue between 1 and 10),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, program_key, week)
);
create index coach_checkins_user_idx on public.coach_checkins (user_id, program_key, week);

-- Storico delle misure del corpo (per ora solo la circonferenza vita). Una misura per tipo e giorno locale 'YYYY-MM-DD'
-- (regola 6): misurare due volte lo stesso giorno sostituisce la prima.
create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  kind text not null check (kind in ('waist')),
  value_cm numeric(5, 1) not null check (value_cm between 20 and 300),
  created_at timestamptz not null default now(),
  unique (user_id, kind, measured_on)
);
create index body_measurements_user_idx on public.body_measurements (user_id, kind, measured_on desc);

-- Video della checklist già mandati: una riga = fatto; togliere la spunta cancella la riga.
create table public.coach_video_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_key text not null check (program_key ~ '^[a-z0-9_-]{1,40}$'),
  -- Chiave del video nel file della scheda (checkin.videoTasks[].id).
  item_key text not null check (item_key ~ '^[a-z0-9_-]{1,40}$'),
  done_at timestamptz not null default now(),
  unique (user_id, program_key, item_key)
);
create index coach_video_checks_user_idx on public.coach_video_checks (user_id, program_key);

alter table public.coach_checkins enable row level security;
alter table public.body_measurements enable row level security;
alter table public.coach_video_checks enable row level security;
revoke all on table public.coach_checkins, public.body_measurements, public.coach_video_checks from public, anon, authenticated;
grant select, insert, update, delete on table public.coach_checkins, public.body_measurements, public.coach_video_checks to authenticated;

create policy "coach_checkins_select_own" on public.coach_checkins for select to authenticated using (user_id = (select auth.uid()));
create policy "coach_checkins_insert_own" on public.coach_checkins for insert to authenticated with check (user_id = (select auth.uid()));
create policy "coach_checkins_update_own" on public.coach_checkins for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "coach_checkins_delete_own" on public.coach_checkins for delete to authenticated using (user_id = (select auth.uid()));

create policy "body_measurements_select_own" on public.body_measurements for select to authenticated using (user_id = (select auth.uid()));
create policy "body_measurements_insert_own" on public.body_measurements for insert to authenticated with check (user_id = (select auth.uid()));
create policy "body_measurements_update_own" on public.body_measurements for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "body_measurements_delete_own" on public.body_measurements for delete to authenticated using (user_id = (select auth.uid()));

create policy "coach_video_checks_select_own" on public.coach_video_checks for select to authenticated using (user_id = (select auth.uid()));
create policy "coach_video_checks_insert_own" on public.coach_video_checks for insert to authenticated with check (user_id = (select auth.uid()));
create policy "coach_video_checks_update_own" on public.coach_video_checks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "coach_video_checks_delete_own" on public.coach_video_checks for delete to authenticated using (user_id = (select auth.uid()));

commit;
