-- Migrazione 021 (Gym V2, prompt 2, ADR-097): motore degli allenamenti. SOLO aggiunte, retrocompatibili: nessuna colonna
-- esistente cambia o sparisce, le righe vecchie ricevono valori coerenti (backfill) e l'app di prima continua a funzionare.
--
-- Sessione: stato esplicito (planned | active | paused | auto_closed_draft | completed | discarded), ultima attività (serve
-- alla chiusura automatica dell'allenamento dimenticato, prompt 4), pause, legame con la seduta del piano e settimana del blocco.
-- Esercizio: gruppo di superserie e legame con l'esercizio e il muscolo del piano (le "serie dirette" si contano sul muscolo del piano).
-- Serie: RIR reale, nota e segnalazione di dolore.

begin;

alter table public.workout_sessions
  add column status text not null default 'active'
    check (status in ('planned', 'active', 'paused', 'auto_closed_draft', 'completed', 'discarded')),
  add column last_activity_at timestamptz,
  -- Pause: [{"from": ISO, "to": ISO | null}], l'ultima senza "to" è in corso.
  add column pauses jsonb not null default '[]' check (jsonb_typeof(pauses) = 'array'),
  add column plan_key text check (plan_key is null or plan_key ~ '^[a-z0-9_-]{1,40}$'),
  add column plan_session_id text check (plan_session_id is null or plan_session_id ~ '^[a-z0-9_-]{1,40}$'),
  add column week_index smallint check (week_index is null or week_index between 1 and 52);

-- Righe esistenti: senza fine = in corso, con fine = completata; ultima attività = ultima serie spuntata o, in mancanza, fine/inizio.
update public.workout_sessions s
set status = case when s.ended_at is null then 'active' else 'completed' end,
    last_activity_at = coalesce(
      (select max(w.completed_at) from public.workout_sets w join public.workout_session_exercises e on e.id = w.session_exercise_id where e.session_id = s.id),
      s.ended_at,
      s.started_at
    );
alter table public.workout_sessions alter column last_activity_at set not null;
alter table public.workout_sessions alter column last_activity_at set default now();

-- Coerenza: finita (ended_at) se e solo se lo stato non è "in corso".
alter table public.workout_sessions
  add constraint workout_sessions_status_matches_end check ((status in ('planned', 'active', 'paused')) = (ended_at is null));

create index workout_sessions_user_status_idx on public.workout_sessions (user_id, status, started_at desc);

alter table public.workout_session_exercises
  add column superset_group text check (superset_group is null or char_length(superset_group) <= 8),
  add column plan_exercise_id text check (plan_exercise_id is null or char_length(plan_exercise_id) <= 60),
  add column plan_muscle text check (plan_muscle is null or plan_muscle ~ '^[a-z0-9_]{1,40}$');

alter table public.workout_sets
  add column rir smallint check (rir is null or rir between 0 and 10),
  add column note text check (note is null or char_length(note) <= 200),
  add column pain boolean not null default false;

-- Ultima attività: ogni serie o esercizio scritti spostano `last_activity_at` in avanti (mai indietro). Per una serie spuntata vale
-- l'orario della spunta (deciso dal telefono), altrimenti l'istante di arrivo. Un guasto qui non blocca mai il salvataggio.
create function public.touch_session_activity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_session uuid;
  v_at timestamptz;
begin
  if tg_table_name = 'workout_sets' then
    select e.session_id into v_session from public.workout_session_exercises e where e.id = new.session_exercise_id;
    v_at := coalesce(new.completed_at, now());
  else
    v_session := new.session_id;
    v_at := now();
  end if;
  update public.workout_sessions s
  set last_activity_at = greatest(s.last_activity_at, least(v_at, now() + interval '5 minutes'))
  where s.id = v_session;
  return new;
exception when others then
  return new;
end;
$$;
create trigger workout_sets_touch_activity after insert or update on public.workout_sets for each row execute function public.touch_session_activity();
create trigger workout_session_exercises_touch_activity after insert or update on public.workout_session_exercises for each row execute function public.touch_session_activity();
revoke execute on function public.touch_session_activity() from public, anon, authenticated;

-- "Ultima volta": solo allenamenti CONFERMATI (le bozze di chiusura automatica non contano, prompt 4).
create or replace function public.last_sets(p_catalog_ids uuid[], p_user_exercise_ids uuid[])
returns table (catalog_id uuid, user_exercise_id uuid, session_date date, set_number int, kind text, weight_kg numeric, reps smallint)
language sql
stable
set search_path = ''
as $$
  with latest as (
    select distinct on (se.catalog_id, se.user_exercise_id) se.id, se.catalog_id, se.user_exercise_id, s.session_date
    from public.workout_session_exercises se
    join public.workout_sessions s on s.id = se.session_id
    where s.status = 'completed'
      and se.status = 'done'
      and (se.catalog_id = any (p_catalog_ids) or se.user_exercise_id = any (p_user_exercise_ids))
      and exists (select 1 from public.workout_sets w where w.session_exercise_id = se.id and w.done)
    order by se.catalog_id, se.user_exercise_id, s.started_at desc
  )
  select l.catalog_id, l.user_exercise_id, l.session_date, w.set_number, w.kind, w.weight_kg, w.reps
  from latest l
  join public.workout_sets w on w.session_exercise_id = l.id and w.done
  order by l.catalog_id, l.user_exercise_id, w.set_number;
$$;

commit;
