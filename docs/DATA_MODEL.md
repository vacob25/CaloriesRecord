# Modello dati

Postgres su Supabase. Una migrazione SQL numerata per volta in `supabase/migrations/`, mai modifiche a mano dal pannello senza salvarle come migrazione.

## Convenzioni
- Ogni tabella: `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade` e RLS attiva.
- Giorni = colonna `date` (giorno locale Europe/Rome, calcolato dal client con `lib/dates.ts`). Mai `timestamptz` per un giorno: a mezzanotte UTC sbaglierebbe giorno.
- Valori nutrizionali dei cibi (`foods.*_100g`) in `numeric(8,2)`; snapshot delle voci pasto (`meal_entries.kcal` e macro) in `numeric(7,1)`; grammi/ml in `numeric(8,1)`. Calorie intere dove ha senso (`daily_targets`, `tdee_estimates`).
- Snapshot: una voce pasto copia nome, kcal e macro al momento dell'inserimento. Modificare o cancellare un cibo non cambia lo storico.
- Valori nutrizionali dei cibi per 100 g, o per 100 ml quando `unit = 'ml'`. Cibi "a porzione" salvano anche `serving_g` per proporre la quantità.
- `updated_at` si aggiorna da solo con il trigger `set_updated_at()` su `profiles`, `foods` e `daily_targets`.
- Le funzioni dei trigger hanno `set search_path = ''` e nessuno può chiamarle via API (`revoke execute … from public, anon, authenticated`).

## Tabelle

### profiles (una riga per utente)
| Colonna | Tipo | Note |
| --- | --- | --- |
| user_id | uuid PK | |
| sex | text not null | `male` / `female` (serve solo alla formula) |
| birth_date | date not null | inserita nell'app (mai nel repo); l'età si calcola, non si salva |
| height_cm | numeric(5,1) not null | `> 0` (i limiti 100-250 li controlla l'app, §10) |
| activity_factor | numeric(4,3) | default 1.600, `> 0`; la ricalibrazione lo aggiorna |
| surplus_pct | numeric(4,3) | default 0.100 (10%) |
| training_bonus_kcal | int | default 200 |
| goal_weight_kg | numeric(4,1) | nullable, impostato dall'utente nell'app |
| protein_g_per_kg | numeric(3,2) | default 2.00, `>= 0` |
| fat_g_per_kg | numeric(3,2) | default 1.00, `>= 0` |
| water_goal_ml | int | nullable, > 0; obiettivo acqua scelto dall'utente (migrazione 003, ADR-049) |
| goal | text | default `bulk`, in (`bulk`,`maintain`,`cut`) (migrazione 006, ADR-066) |
| cut_rate_pct | numeric(4,3) | default 0.005, `> 0` e `<= 0.05`: % del peso a settimana (solo cut) |
| sports | jsonb | default `[]`, array di al più 4 nomi (migrazione 008, ADR-073; con la 006 erano 2); la 006 aveva messo `["Palestra","Calcio"]` a tutti i profili esistenti; la 009 li azzera (ADR-077) |
| tutorial_done_at | timestamptz | nullable; vuoto = il tutorial va ancora mostrato (ADR-069) |
| sports_choice_pending | boolean | default false; true = sport azzerati dalla migrazione 009, l'app chiede di sceglierli (ADR-077). Torna false quando l'utente salva gli sport |
| created_at, updated_at | timestamptz | |

### foods
| Colonna | Tipo | Note |
| --- | --- | --- |
| id | uuid PK | |
| name | text not null | non vuoto (`length(trim(name)) > 0`) |
| brand | text | |
| barcode | text | unico per utente se presente |
| source | text | `manual` (default) / `open_food_facts` / `recipe` |
| unit | text | `g` (default) / `ml`: per `ml` i valori `_100g` sono per 100 ml (migrazione 003, ADR-048) |
| portions | jsonb | default `[]`, deve essere una lista; elementi `{name, amount}` con `amount` nell'unità del cibo (es. "1 uovo medio", 50), forma controllata dall'app (zod) |
| kcal_100g, protein_100g, carbs_100g, fat_100g | numeric(8,2) not null | non negativi |
| serving_g | numeric(8,1) | opzionale, `> 0` |
| cooked_weight_g | numeric(8,1) | `> 0`, solo `recipe`: peso totale cotto |
| is_favorite | bool | default false |
| last_used_at | timestamptz | per ordinare i "Recenti" |
| created_at, updated_at | timestamptz | |

Vincoli: `foods_nutrients_non_negative` (`kcal_100g`, `protein_100g`, `carbs_100g`, `fat_100g` ≥ 0); `foods_cooked_weight_only_recipe` (`cooked_weight_g is null or source = 'recipe'`); `unique (id, user_id)`, che serve alle chiavi esterne composte (ADR-022). Indici: unico parziale su `(user_id, barcode) where barcode is not null`; `(user_id, name)`; `(user_id, last_used_at desc)`.

Trigger `check_food_source_change` (solo quando cambia `source`): un cibo usato come ingrediente non può diventare ricetta, e una ricetta con ingredienti non può cambiare tipo.

### recipe_items
`id`, `recipe_food_id`, `ingredient_food_id`, `grams numeric(8,1) > 0`, `created_at`. Chiavi esterne composte (ADR-022): `(recipe_food_id, user_id)` → `foods (id, user_id)` ON DELETE CASCADE; `(ingredient_food_id, user_id)` → `foods (id, user_id)` ON DELETE RESTRICT. `check (recipe_food_id <> ingredient_food_id)`. Indici su `recipe_food_id` e su `ingredient_food_id`. In v1 un ingrediente non può essere a sua volta una ricetta e `recipe_food_id` deve essere una ricetta (verificato dall'app e dal trigger `check_recipe_item`). Valori della ricetta: somma degli ingredienti diviso `cooked_weight_g` × 100, ricalcolati e salvati su `foods` a ogni modifica.

### meal_entries
| Colonna | Tipo | Note |
| --- | --- | --- |
| id | uuid PK | |
| entry_date | date not null | giorno locale |
| meal_type | text not null | chiave di un pasto dell'utente (`meal_slots.slot_key`, migrazione 007; di partenza `breakfast` / `morning_snack` "Snack" / `lunch` / `dinner` / `snack` "Spuntino") |
| food_id | uuid null | `(food_id, user_id)` → `foods (id, user_id)` ON DELETE SET NULL (food_id): si azzera solo `food_id` (ADR-022) |
| food_name | text not null | snapshot |
| grams | numeric(8,1) > 0 | quantità nell'unità `unit` (il nome resta `grams` anche per i ml) |
| unit | text | `g` / `ml`, snapshot dell'unità del cibo (migrazione 003) |
| kcal | numeric(7,1) | snapshot calcolato, `>= 0` |
| protein_g, carbs_g, fat_g | numeric(7,1) | snapshot calcolato, `>= 0` |
| created_at | timestamptz | |

Indici su `(user_id, entry_date)` e su `food_id`.

### weight_logs
`id`, `log_date date not null`, `weight_kg numeric(4,1)` con `check (weight_kg between 30 and 250)`. Unico su `(user_id, log_date)`: una pesata al giorno, la seconda sostituisce la prima (upsert).

### daily_targets
| Colonna | Tipo | Note |
| --- | --- | --- |
| user_id, target_date | PK composta | |
| training_type | text | `rest` (default) oppure gli sport del giorno: `sport_1`, `sport_1+sport_3`… (numeri 1-4 in ordine = posizione in `profiles.sports`); vincolo `rest` o `^sport_[1-4](\+sport_[1-4]){0,3}$` (migrazione 008; con la 006 era `rest`/`sport_1`/`sport_2`/`both`) |
| target_kcal | int | già con bonus allenamento |
| protein_g, carbs_g, fat_g | int | |
| maintenance_kcal | int | mantenimento usato quel giorno |
| created_at, updated_at | timestamptz | |

Si crea alla prima apertura del giorno, copiando i parametri del profilo di quel momento. Cambiare il tipo di allenamento aggiorna solo quella riga. I giorni passati non si ricalcolano mai quando cambia il profilo.

### meal_slots (migrazione 007)
| Colonna | Tipo | Note |
| --- | --- | --- |
| user_id, slot_key | PK composta | `slot_key` è stabile (non cambia se rinomini): i cinque di partenza `breakfast`/`morning_snack`/`lunch`/`dinner`/`snack`, i nuovi `custom_` + 8 esadecimali |
| name | text | 1-20 caratteri senza spazi ai bordi; unico per utente senza distinguere le maiuscole (indice su `lower(name)`) |
| position | int | 0-99, l'ordine in Oggi |
| created_at | timestamptz | |

Il trigger `profiles_seed_meal_slots` crea i cinque pasti di partenza alla creazione del profilo; la migrazione li crea per chi esiste già. `meal_entries.meal_type` non ha più l'elenco fisso: ha la chiave esterna `(user_id, meal_type) → meal_slots` con NO ACTION, quindi un pasto con voci non si elimina ma la cancellazione dell'account (cascata da `auth.users`) funziona. Il limite di 8 pasti è dell'app, non del database.

### water_entries (migrazione 003)
`id`, `entry_date date not null` (giorno locale), `ml int` con `check (ml > 0 and ml <= 5000)`, `container text` (migrazione 004: `glass` / `small-bottle` / `bottle`, l'id di un contenitore personale, oppure null per una quantità libera; testo e non chiave esterna, così eliminare un contenitore non tocca le aggiunte), `created_at`. Indice su `(user_id, entry_date)`. Niente calorie: l'acqua non entra in `meal_entries`.

### drink_containers (migrazione 003)
`id`, `name text` non vuoto, `ml int` con `check (ml > 0 and ml <= 5000)`, `created_at`. Indice su `user_id`. Contenitori personali (es. borraccia); i tre rapidi (bicchiere, bottiglietta, bottiglia) sono costanti nell'app, non righe.

### tdee_estimates
`id`, `week_start date not null`, `window_days int` (`> 0`), `avg_intake_kcal int`, `trend_slope_kg_week numeric(5,3)`, `estimated_maintenance_kcal int`, `proposed_maintenance_kcal int` (null se nessuna proposta), `status text` (`pending` default / `accepted` / `rejected` / `none`), `created_at`. I valori calcolati possono essere null quando i dati non bastano (`none`). Indice su `(user_id, week_start)`, **non unico**: una riga per settimana la garantisce l'app (ADR-045). Accettare una proposta aggiorna `profiles.activity_factor` (= mantenimento proposto / BMR attuale), non esiste un campo di override (ADR-009).

### allowed_emails (migrazione 005)
`email text` chiave primaria (`check`: minuscola, senza spazi ai lati, forma di un'email), `note text`, `created_at`. Nessun `user_id`: non è un dato di un utente ma l'elenco degli invitati. RLS attiva, `revoke all … from anon, authenticated, public`, nessuna policy per loro: dall'app non si legge né si scrive. Solo `supabase_auth_admin` ha `select` (con una policy), per la hook. Le email si aggiungono dal SQL Editor.

### push_subscriptions (migrazione 011, Fase 1 notifiche, ADR-086)
Un indirizzo tecnico per ogni dispositivo con le notifiche attive. `id uuid`, `user_id` (default `auth.uid()`, cascade), `endpoint text` (https, 20-2048), `p256dh_key text`, `auth_secret text`, `created_at`; unico `(user_id, endpoint)`. RLS: select/insert/update/delete solo delle proprie righe. Non sono dati di salute e non si esportano (`NOT_EXPORTED_TABLES`). Da sole non bastano per inviare: serve la chiave VAPID privata, solo nei segreti di Supabase.

### reminder_settings, reminder_status, reminder_log (migrazione 012, Fase 2 notifiche, ADR-087)
- `reminder_settings`: `user_id`, `slot` (`meal:<chiave del pasto>`, in Fase 8 anche `workout`), `enabled`, `time_weekday time`, `time_weekend time` (null = lo stesso), `timezone` (solo `Europe/Rome`), `proposal_dismissed_day date`, `updated_at`; chiave primaria `(user_id, slot)`; minuti multipli di 5, senza secondi. RLS: tutto sulle proprie righe. Si esporta (`EXPORT_TABLES`).
- `reminder_status`: `(user_id, slot, day)`, `done_at`. Lo scrive il trigger `mark_meal_reminder_done` quando una voce entra o viene spostata in un pasto. RLS sulle proprie righe. Non si esporta.
- `reminder_log`: `(user_id, slot, day)`, `sent_at`, `accepted` (dispositivi che hanno risposto 2xx). L'utente può solo leggerlo; lo scrive la funzione con la chiave di servizio. Non si esporta.
- Funzioni: `due_reminders(p_now timestamptz default now())` e `verify_cron_secret(p_secret text)`: `security definer`, `set search_path = ''`, execute solo a `service_role`. `mark_meal_reminder_done()`: funzione trigger, execute revocato a tutti.

### exercise_catalog e user_exercises (migrazioni 013-014, Fase 3, ADR-089)
- `exercise_catalog` (**globale, senza `user_id`**, eccezione alla regola 3 di CLAUDE.md, ADR-089): `id`, `source` + `source_id` (unici), `name_en`, `name_it`, `name_needs_review`, `equipment` (11 valori), `primary_muscles text[]` (≥ 1) e `secondary_muscles text[]` (17 valori ammessi), `category`, `mechanic`, `force`, `level`. RLS attiva; `select` solo per `authenticated`; nessun permesso né policy di scrittura. I dati li mette la migrazione 014, generata da `scripts/exercises/build.mjs`.
- `user_exercises`: `id`, `user_id` (default `auth.uid()`, cascade), `catalog_id` (nullo = esercizio creato dall'utente; `on delete restrict`), `name`, `equipment`, `primary_muscles`, `secondary_muscles` (nulli = come nel catalogo), `notes` (≤ 2000), `is_hidden`, `created_at`, `updated_at`. Un esercizio senza `catalog_id` deve avere nome, attrezzo e gruppi principali. Unici `(id, user_id)` e `(user_id, catalog_id)` dove `catalog_id` non è nullo. RLS: tutto sulle proprie righe. Si esporta (`EXPORT_TABLES`); il catalogo no (`NOT_EXPORTED_TABLES`).

### workout_plans, workout_days, workout_day_exercises (migrazione 016, Fase 4, ADR-090)
- `workout_plans`: `id`, `user_id`, `name` (1-80), `is_archived`, `created_at`, `updated_at`; unico `(id, user_id)`.
- `workout_days`: `plan_id` (chiave composta con `user_id`, cascade), `name` (1-40), `weekday` (1-7 ISO, nullo), `position`.
- `workout_day_exercises`: `day_id` (composta, cascade), `catalog_id` → `exercise_catalog` o `user_exercise_id` → `user_exercises` (composta, `no action`), uno solo dei due; `position`, `sets` (1-20), `reps_min` (1-100) e `reps_max` (nullo = numero fisso, ≥ `reps_min`), `weights_kg numeric(6,1)[]` (al massimo `sets` valori, 0-1000, nulli ammessi), `rest_seconds` (5-1800, nullo), `note` (≤ 500). RLS: tutto sulle proprie righe. Si esportano.
- Migrazione 018 (ADR-092): `reps_per_set smallint[]` (al massimo `sets` valori, 1-100, nulli ammessi); dove manca vale `reps_min`. `reps_min`/`reps_max` seguono il minimo e il massimo delle serie. Le funzioni di duplicazione copiano anche `reps_per_set`.
- Funzioni `duplicate_workout_plan(uuid)` e `duplicate_workout_day(uuid)`: `security invoker`, `set search_path = ''`, execute solo ad `authenticated`; il giorno duplicato va in fondo, senza giorno della settimana, con "(copia)".

### workout_sessions, workout_session_exercises, workout_sets (migrazione 017, Fase 5a, ADR-091)
- `workout_sessions`: `user_id`, `session_date` (giorno locale), `started_at`, `ended_at` (nullo = in corso, ≥ inizio), `plan_id`/`day_id` (composte, `on delete set null`), `plan_name`, `day_name`, `note`.
- `workout_session_exercises`: `session_id` (composta, cascade), `exercise_name`, `equipment`, `primary_muscles`, `secondary_muscles` (copie), `catalog_id` o `user_exercise_id` (al massimo uno, `set null`), `planned_sets/reps_min/reps_max/rest_seconds`, `status` (todo/done/skipped), `note`, `position`.
- `workout_sets`: `session_exercise_id` (composta, cascade), `set_number` 1-50, `kind` (warmup/normal/drop), `weight_kg` 0-1000, `reps` 0-200, `done`, `completed_at`.
**Migrazione 021 (Gym V2, ADR-097), solo aggiunte** (applicata sul database reale il 06/12/2026, dopo backup):
- `workout_sessions`: `status` (planned/active/paused/auto_closed_draft/completed/discarded; `ended_at` nulla se e solo se planned/active/paused), `last_activity_at` (avanza da sola per un trigger a ogni serie o esercizio scritti), `pauses` jsonb `[{from, to|null}]`, `plan_key`, `plan_session_id` (scheda del coach e seduta), `week_index` 1-52.
- `workout_session_exercises`: `superset_group` (lettera), `plan_exercise_id`, `plan_muscle` (muscolo del piano, su cui si contano le serie dirette).
- `workout_sets`: `rir` 0-10, `note` ≤ 200, `pain` (fastidio segnalato).
- `last_sets` considera solo `status = 'completed'`.
- Trigger `mark_workout_reminder_done` (all'inserimento di una sessione segna `reminder_status` slot `workout`) e funzione `last_sets(uuid[], uuid[])` (`security invoker`, solo `authenticated`). RLS: tutto sulle proprie righe. Si esportano.

### coach_programs (migrazione 019, step 38, ADR-093)
- `id`, `user_id` (default `auth.uid()`, cascade), `program_key` (campo `id` del file, `^[a-z0-9_-]{1,40}$`), `title` (1-200), `start_date` e `end_date` (giorni locali, fine ≥ inizio), `data jsonb` (oggetto, ≤ 256 kB; la forma la controlla l'app con zod), `imported_at`. Unico `(user_id, program_key)`: reimportare un blocco lo sostituisce. RLS: tutto sulle proprie righe. Si esporta.

### coach_checkins, body_measurements, coach_video_checks (migrazione 020, step 39, ADR-094)
- `coach_checkins`: `user_id`, `program_key`, `week` (1-52), `avg_weight_kg`, `energy` (1-5), `sleep_hours` (0-24), `sleep_quality` (1-5), `pain_where` (≤ 100), `pain_level` (0-10), `performance` (`up`/`same`/`down`), `fatigue` (1-10), `note` (≤ 500), `created_at`, `updated_at`. Tutti i valori sono facoltativi. Unico `(user_id, program_key, week)`.
- `body_measurements`: `user_id`, `measured_on` (giorno locale), `kind` (`waist`), `value_cm` (20-300). Unico `(user_id, kind, measured_on)`.
- `coach_video_checks`: `user_id`, `program_key`, `item_key`, `done_at`. Unico `(user_id, program_key, item_key)`.
- RLS: tutto sulle proprie righe, 4 policy per tabella. Si esportano. Nessuna chiave esterna verso `coach_programs`.

## Funzioni
- `save_recipe(p_recipe_id, p_name, p_cooked_weight_g, p_kcal_100g, p_protein_100g, p_carbs_100g, p_fat_100g, p_items)` (migrazione 002, ADR-029): crea o aggiorna una ricetta e sostituisce i suoi `recipe_items` in una sola transazione; almeno un ingrediente. `security invoker` (vale la RLS), `set search_path = ''`, `revoke execute … from public, anon` e `grant execute … to authenticated`. I valori per 100 g li calcola l'app.
- `hook_before_user_created(event jsonb)` (migrazione 005, ADR-064): auth hook "Before User Created". Legge `event->'user'->>'email'`, la confronta in minuscolo con `allowed_emails`: `{}` = crea l'utente, `{"error": {"http_code": 403, "message": …}}` = rifiuta. Non security definer: execute solo a `supabase_auth_admin` (revocato a public, anon, authenticated), `set search_path = ''`.
- `delete_my_account()` (migrazione 005, ADR-065): security definer, `set search_path = ''`; senza sessione errore 42501; cancella `recipe_items` e poi la riga di `auth.users` con `id = auth.uid()` (il resto a cascata). Execute solo ad authenticated.
- Indice `recipe_items (user_id)` (migrazione 005): le altre tabelle avevano già un indice o una chiave che comincia con `user_id`.
- Trigger: `set_updated_at`, `check_recipe_item`, `check_food_source_change` (vedi sopra) e `seed_meal_slots` (migrazione 007, sui `profiles`: crea i cinque pasti di partenza). Tutte hanno `revoke execute … from public, anon, authenticated` (per `seed_meal_slots` dalla migrazione 010); `rls_two_users.sql` controlla che nessuna funzione trigger sia eseguibile da anon o authenticated.

## Row Level Security (modello da applicare a TUTTE le tabelle)
```sql
alter table public.foods enable row level security;

create policy "foods_select_own" on public.foods
  for select to authenticated using (user_id = (select auth.uid()));
create policy "foods_insert_own" on public.foods
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "foods_update_own" on public.foods
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "foods_delete_own" on public.foods
  for delete to authenticated using (user_id = (select auth.uid()));
```
Nessuna policy e **nessun grant** per `anon`: senza login non si legge né scrive niente.

### Grant espliciti (obbligatori)
Dal 2026 le tabelle create nello schema `public` non sono più esposte automaticamente alla Data API: senza `grant` l'app riceve l'errore `42501 permission denied for table …` (progetti nuovi dal 30 maggio 2026, tutti i progetti dal 30 ottobre 2026). Ogni tabella della migrazione deve avere, subito dopo `create table`:
```sql
revoke all on table public.foods from anon, authenticated;   -- prima si toglie tutto (ADR-021: niente TRUNCATE)
grant select, insert, update, delete on table public.foods to authenticated;
-- niente grant a anon; service_role non serve (non lo usiamo)
```
Il grant dice *chi può provare* a toccare la tabella; la RLS dice *quali righe*. Servono entrambi. Dopo ogni migrazione, verificare con due utenti di prova che l'utente A non veda mai le righe di B (test in SECURITY.md).

## Query frequenti (per gli indici)
- Pasti di un giorno: `entry_date = $1` ordinati per `created_at`.
- Recenti: calcolati nell'app dall'elenco completo dei propri cibi (`listFoods`), ordinati per `last_used_at` decrescente e tagliati a 20 (`lib/meals.ts`); nessun `limit` in SQL.
- Ricerca nei propri cibi: nell'app su tutti i propri cibi, senza accenti né maiuscole (`lib/search.ts`, ADR-032); nessun full-text in v1.
- Peso ultimi 28-90 giorni: `log_date >= $1` ordinato per data.
- Statistiche settimana/mese: somma di `meal_entries` per `entry_date` nel range, unita a `daily_targets`.
