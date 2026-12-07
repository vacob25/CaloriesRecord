import type { EquipmentKey, MuscleKey } from '../lib/exercises'
import { autoCloseFields, isForgotten } from '../lib/autoClose'
import type { HistorySession } from '../lib/progression'
import { lastKey, type ExerciseStatus, type Pause, type SessionStatus, type LastSet, type LastTime, type Session, type SessionExercise, type SessionSet, type SetKind } from '../lib/workoutSession'
import { throwIfError } from './dbErrors'
import { getSupabase } from './supabase'

// Sessioni di allenamento (Fase 5a, ADR-091): sessione → esercizi (con istantanea) → serie. RLS: solo righe proprie.
// Ogni riga ha l'id deciso dall'app e si scrive con "inserisci o aggiorna per id": ripetere una richiesta non crea doppioni.

interface SessionRow {
  id: string
  session_date: string
  started_at: string
  ended_at: string | null
  plan_id: string | null
  day_id: string | null
  plan_name: string | null
  day_name: string | null
  note: string | null
  status: SessionStatus
  last_activity_at: string
  pauses: Pause[]
  plan_key: string | null
  plan_session_id: string | null
  week_index: number | null
}
interface ExerciseRow {
  id: string
  session_id: string
  position: number
  exercise_name: string
  equipment: EquipmentKey
  primary_muscles: MuscleKey[]
  secondary_muscles: MuscleKey[]
  catalog_id: string | null
  user_exercise_id: string | null
  planned_sets: number | null
  planned_reps_min: number | null
  planned_reps_max: number | null
  planned_rest_seconds: number | null
  status: ExerciseStatus
  note: string | null
  superset_group: string | null
  plan_exercise_id: string | null
  plan_muscle: string | null
}
interface SetRow {
  id: string
  session_exercise_id: string
  set_number: number
  kind: SetKind
  weight_kg: number | string | null
  reps: number | null
  done: boolean
  completed_at: string | null
  rir: number | null
  note: string | null
  pain: boolean
}

const SESSION_COLUMNS = 'id, session_date, started_at, ended_at, plan_id, day_id, plan_name, day_name, note, status, last_activity_at, pauses, plan_key, plan_session_id, week_index'
const EXERCISE_COLUMNS =
  'id, session_id, position, exercise_name, equipment, primary_muscles, secondary_muscles, catalog_id, user_exercise_id, planned_sets, planned_reps_min, planned_reps_max, planned_rest_seconds, status, note, superset_group, plan_exercise_id, plan_muscle'
const SET_COLUMNS = 'id, session_exercise_id, set_number, kind, weight_kg, reps, done, completed_at, rir, note, pain'

const toSet = (row: SetRow): SessionSet => ({
  id: row.id,
  number: row.set_number,
  kind: row.kind,
  weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
  reps: row.reps,
  done: row.done,
  completedAt: row.completed_at,
  rir: row.rir,
  note: row.note ?? '',
  pain: row.pain,
})

const setRow = (exerciseId: string, set: SessionSet) => ({
  id: set.id,
  session_exercise_id: exerciseId,
  set_number: set.number,
  kind: set.kind,
  weight_kg: set.weightKg,
  reps: set.reps,
  done: set.done,
  completed_at: set.completedAt,
  rir: set.rir,
  note: set.note.trim() === '' ? null : set.note,
  pain: set.pain,
})

const exerciseRow = (sessionId: string, exercise: SessionExercise) => ({
  id: exercise.id,
  session_id: sessionId,
  position: exercise.position,
  exercise_name: exercise.name,
  equipment: exercise.equipment,
  primary_muscles: exercise.primaryMuscles,
  secondary_muscles: exercise.secondaryMuscles,
  catalog_id: exercise.catalogId,
  user_exercise_id: exercise.userExerciseId,
  planned_sets: exercise.plannedSets,
  planned_reps_min: exercise.plannedRepsMin,
  planned_reps_max: exercise.plannedRepsMax,
  planned_rest_seconds: exercise.plannedRestSeconds,
  status: exercise.status,
  note: exercise.note.trim() === '' ? null : exercise.note,
  superset_group: exercise.supersetGroup,
  plan_exercise_id: exercise.planExerciseId,
  plan_muscle: exercise.planMuscle,
})

const IN_LIMIT = 200

export async function getSession(id: string): Promise<Session | null> {
  const supabase = getSupabase()
  const { data: session, error } = await supabase.from('workout_sessions').select(SESSION_COLUMNS).eq('id', id).maybeSingle()
  throwIfError(error)
  if (!session) return null
  const { data: exercises, error: exercisesError } = await supabase.from('workout_session_exercises').select(EXERCISE_COLUMNS).eq('session_id', id).order('position').order('created_at')
  throwIfError(exercisesError)
  const exerciseRows = (exercises ?? []) as ExerciseRow[]
  let setRows: SetRow[] = []
  if (exerciseRows.length > 0) {
    const result = await supabase.from('workout_sets').select(SET_COLUMNS).in('session_exercise_id', exerciseRows.map((row) => row.id)).order('set_number')
    throwIfError(result.error)
    setRows = (result.data ?? []) as SetRow[]
  }
  return toSession(session as SessionRow, exerciseRows, setRows)
}

function toSession(sessionRow: SessionRow, exerciseRows: ExerciseRow[], setRows: SetRow[]): Session {
  const row = sessionRow
  return {
    id: row.id,
    date: row.session_date,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    planId: row.plan_id,
    dayId: row.day_id,
    planName: row.plan_name,
    dayName: row.day_name,
    note: row.note ?? '',
    status: row.status,
    lastActivityAt: row.last_activity_at,
    pauses: Array.isArray(row.pauses) ? row.pauses : [],
    planKey: row.plan_key,
    planSessionId: row.plan_session_id,
    weekIndex: row.week_index,
    exercises: exerciseRows.map((exercise) => ({
      id: exercise.id,
      position: exercise.position,
      name: exercise.exercise_name,
      equipment: exercise.equipment,
      primaryMuscles: exercise.primary_muscles,
      secondaryMuscles: exercise.secondary_muscles,
      catalogId: exercise.catalog_id,
      userExerciseId: exercise.user_exercise_id,
      plannedSets: exercise.planned_sets,
      plannedRepsMin: exercise.planned_reps_min,
      plannedRepsMax: exercise.planned_reps_max,
      plannedRestSeconds: exercise.planned_rest_seconds,
      status: exercise.status,
      note: exercise.note ?? '',
      supersetGroup: exercise.superset_group,
      planExerciseId: exercise.plan_exercise_id,
      planMuscle: exercise.plan_muscle,
      sets: setRows.filter((set) => set.session_exercise_id === exercise.id).map(toSet),
    })),
  }
}

/** La sessione iniziata e non ancora terminata più recente (per "Riprendi allenamento"), o null. */
const OPEN: SessionStatus[] = ['active', 'paused']

export interface ActiveSessionInfo {
  id: string
  startedAt: string
  status: SessionStatus
  pauses: Pause[]
  dayName: string | null
  planName: string | null
}

/**
 * L'allenamento aperto (in corso o in pausa), se c'è. La stessa lettura chiude prima quelli dimenticati (ADR-099: fermi da
 * `hours` ore → bozza da confermare): una richiesta sola all'apertura dell'app serve sia alla barra "Allenamento in corso" sia
 * alla chiusura automatica. L'aggiornamento è idempotente e sicuro con più dispositivi: vale solo se la riga è ancora aperta e
 * con la stessa `last_activity_at` letta (se nel frattempo c'è stata attività, non si chiude).
 */
export async function getActiveSession(now: string, hours?: number): Promise<{ active: ActiveSessionInfo | null; closed: number }> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('id, status, started_at, last_activity_at, pauses, plan_name, day_name')
    .in('status', OPEN)
    .order('started_at', { ascending: false })
  throwIfError(error)
  const rows = (data ?? []) as { id: string; status: SessionStatus; started_at: string; last_activity_at: string; pauses: Pause[]; plan_name: string | null; day_name: string | null }[]
  let closed = 0
  let active: ActiveSessionInfo | null = null
  for (const row of rows) {
    if (isForgotten({ status: row.status, lastActivityAt: row.last_activity_at }, now, hours)) {
      const fields = autoCloseFields({ startedAt: row.started_at, lastActivityAt: row.last_activity_at, pauses: row.pauses })
      const result = await supabase
        .from('workout_sessions')
        .update({ ended_at: fields.endedAt, status: fields.status, pauses: fields.pauses })
        .eq('id', row.id)
        .in('status', OPEN)
        .eq('last_activity_at', row.last_activity_at)
        .select('id')
      throwIfError(result.error)
      if ((result.data?.length ?? 0) > 0) {
        closed += 1
        continue
      }
    }
    active ??= { id: row.id, startedAt: row.started_at, status: row.status, pauses: row.pauses, dayName: row.day_name, planName: row.plan_name }
  }
  return { active, closed }
}

export interface SessionListItem {
  id: string
  status: SessionStatus
  planId: string | null
  dayId: string | null
  date: string
  startedAt: string
  endedAt: string | null
  planName: string | null
  dayName: string | null
  exercisesDone: number
  exercisesTotal: number
  workSets: number
}

export async function listRecentSessions(limit = 20, status?: SessionStatus): Promise<SessionListItem[]> {
  const supabase = getSupabase()
  let query = supabase.from('workout_sessions').select('id, session_date, started_at, ended_at, plan_id, day_id, plan_name, day_name, status')
  if (status) query = query.eq('status', status)
  const { data, error } = await query.order('started_at', { ascending: false }).limit(limit)
  throwIfError(error)
  const sessions = (data ?? []) as { status: SessionStatus; id: string; session_date: string; started_at: string; ended_at: string | null; plan_id: string | null; day_id: string | null; plan_name: string | null; day_name: string | null }[]
  if (sessions.length === 0) return []
  const exercises = await supabase.from('workout_session_exercises').select('id, session_id, status').in('session_id', sessions.map((session) => session.id)).limit(2000)
  throwIfError(exercises.error)
  const exerciseRows = (exercises.data ?? []) as { id: string; session_id: string; status: ExerciseStatus }[]
  let sets: { session_exercise_id: string }[] = []
  if (exerciseRows.length > 0) {
    const result = await supabase.from('workout_sets').select('session_exercise_id').in('session_exercise_id', exerciseRows.map((row) => row.id).slice(0, IN_LIMIT * 5)).eq('done', true).neq('kind', 'warmup').limit(5000)
    throwIfError(result.error)
    sets = (result.data ?? []) as { session_exercise_id: string }[]
  }
  const ownerOf = new Map(exerciseRows.map((row) => [row.id, row.session_id]))
  return sessions.map((session) => {
    const own = exerciseRows.filter((row) => row.session_id === session.id)
    return {
      id: session.id,
      status: session.status,
      planId: session.plan_id,
      dayId: session.day_id,
      date: session.session_date,
      startedAt: session.started_at,
      endedAt: session.ended_at,
      planName: session.plan_name,
      dayName: session.day_name,
      exercisesDone: own.filter((row) => row.status === 'done').length,
      exercisesTotal: own.length,
      workSets: sets.filter((set) => ownerOf.get(set.session_exercise_id) === session.id).length,
    }
  })
}

/** "Ultima volta" di più esercizi in una richiesta sola (funzione SQL last_sets). Chiave: `lastKey`. */
export async function fetchLastTimes(refs: readonly { catalogId: string | null; userExerciseId: string | null }[]): Promise<Map<string, LastTime>> {
  const catalogIds = [...new Set(refs.flatMap((ref) => (ref.catalogId ? [ref.catalogId] : [])))]
  const userIds = [...new Set(refs.flatMap((ref) => (ref.userExerciseId ? [ref.userExerciseId] : [])))]
  const result = new Map<string, LastTime>()
  if (catalogIds.length === 0 && userIds.length === 0) return result
  const { data, error } = await getSupabase().rpc('last_sets', { p_catalog_ids: catalogIds, p_user_exercise_ids: userIds })
  throwIfError(error)
  for (const row of (data ?? []) as { catalog_id: string | null; user_exercise_id: string | null; session_date: string; set_number: number; kind: SetKind; weight_kg: number | string | null; reps: number | null }[]) {
    const key = lastKey({ catalogId: row.catalog_id, userExerciseId: row.user_exercise_id })
    const entry = result.get(key) ?? { date: row.session_date, sets: [] as LastSet[] }
    entry.sets.push({ number: row.set_number, kind: row.kind, weightKg: row.weight_kg === null ? null : Number(row.weight_kg), reps: row.reps })
    result.set(key, entry)
  }
  return result
}

async function upsertRows(table: string, rows: Record<string, unknown>[], ignoreDuplicates: boolean): Promise<void> {
  if (rows.length === 0) return
  const { error } = await getSupabase().from(table).upsert(rows, { onConflict: 'id', ignoreDuplicates })
  throwIfError(error)
}

/** Crea la sessione intera (esercizi e serie compresi). Ripetibile: le righe già salvate non si duplicano. */
export async function insertSession(session: Session): Promise<void> {
  await upsertRows(
    'workout_sessions',
    [
      {
        id: session.id,
        session_date: session.date,
        started_at: session.startedAt,
        ended_at: session.endedAt,
        plan_id: session.planId,
        day_id: session.dayId,
        plan_name: session.planName,
        day_name: session.dayName,
        note: session.note.trim() === '' ? null : session.note,
        status: session.status,
        last_activity_at: session.lastActivityAt,
        pauses: session.pauses,
        plan_key: session.planKey,
        plan_session_id: session.planSessionId,
        week_index: session.weekIndex,
      },
    ],
    true,
  )
  await upsertRows('workout_session_exercises', session.exercises.map((exercise) => exerciseRow(session.id, exercise)), true)
  await upsertRows('workout_sets', session.exercises.flatMap((exercise) => exercise.sets.map((set) => setRow(exercise.id, set))), true)
}

/** Aggiunge un esercizio (con le sue serie) a una sessione già salvata. */
export async function insertSessionExercise(sessionId: string, exercise: SessionExercise): Promise<void> {
  await upsertRows('workout_session_exercises', [exerciseRow(sessionId, exercise)], true)
  await upsertRows('workout_sets', exercise.sets.map((set) => setRow(exercise.id, set)), true)
}

/** Salva i valori di una o più serie di un esercizio (inserisce o aggiorna per id). */
export async function saveSets(exerciseId: string, sets: readonly SessionSet[]): Promise<void> {
  await upsertRows('workout_sets', sets.map((set) => setRow(exerciseId, set)), false)
}

export async function deleteSetRow(id: string): Promise<void> {
  const { error } = await getSupabase().from('workout_sets').delete().eq('id', id)
  throwIfError(error)
}

export async function saveExerciseFields(id: string, fields: { status?: ExerciseStatus; note?: string }): Promise<void> {
  const columns: Record<string, unknown> = {}
  if (fields.status !== undefined) columns.status = fields.status
  if (fields.note !== undefined) columns.note = fields.note.trim() === '' ? null : fields.note
  const { error } = await getSupabase().from('workout_session_exercises').update(columns).eq('id', id)
  throwIfError(error)
}

export async function deleteSessionExerciseRow(id: string): Promise<void> {
  const { error } = await getSupabase().from('workout_session_exercises').delete().eq('id', id)
  throwIfError(error)
}

export async function saveSessionFields(id: string, fields: { endedAt?: string | null; note?: string; status?: SessionStatus; pauses?: readonly Pause[] }): Promise<void> {
  const columns: Record<string, unknown> = {}
  if (fields.endedAt !== undefined) columns.ended_at = fields.endedAt
  if (fields.status !== undefined) columns.status = fields.status
  if (fields.pauses !== undefined) columns.pauses = fields.pauses
  if (fields.note !== undefined) columns.note = fields.note.trim() === '' ? null : fields.note
  const { error } = await getSupabase().from('workout_sessions').update(columns).eq('id', id)
  throwIfError(error)
}

export async function deleteSessionRow(id: string): Promise<void> {
  const { error } = await getSupabase().from('workout_sessions').delete().eq('id', id)
  throwIfError(error)
}

/** Riscrive i campi degli esercizi (posizione, nome, attrezzo…): riordino e sostituzione. Le serie non si toccano. */
export async function saveExerciseRows(sessionId: string, exercises: readonly SessionExercise[]): Promise<void> {
  await upsertRows('workout_session_exercises', exercises.map((exercise) => exerciseRow(sessionId, exercise)), false)
}

interface HistoryRow {
  workout_sessions: { status: string; session_date: string; started_at: string }
  workout_sets: { kind: SetKind; weight_kg: number | string | null; reps: number | null; rir: number | null; done: boolean }[]
}

/**
 * Le ultime `limit` volte (allenamenti confermati) in cui si è fatto questo esercizio, dalla più recente: serve alla doppia
 * progressione (ADR-098). Una sola richiesta; solo serie spuntate.
 */
export async function fetchExerciseHistory(ref: { catalogId: string | null; userExerciseId: string | null }, excludeSessionId: string, limit = 3): Promise<HistorySession[]> {
  const filter = ref.catalogId ? ['catalog_id', ref.catalogId] : ref.userExerciseId ? ['user_exercise_id', ref.userExerciseId] : null
  if (!filter) return []
  const { data, error } = await getSupabase()
    .from('workout_session_exercises')
    .select('workout_sessions!inner(status, session_date, started_at), workout_sets(kind, weight_kg, reps, rir, done)')
    .eq(filter[0]!, filter[1]!)
    .eq('workout_sessions.status', 'completed')
    .neq('session_id', excludeSessionId)
    .limit(30)
  throwIfError(error)
  return ((data ?? []) as unknown as HistoryRow[])
    .sort((a, b) => b.workout_sessions.started_at.localeCompare(a.workout_sessions.started_at))
    .map((row) => ({
      date: row.workout_sessions.session_date,
      sets: row.workout_sets.filter((set) => set.done).map((set) => ({ kind: set.kind, weightKg: set.weight_kg === null ? null : Number(set.weight_kg), reps: set.reps, rir: set.rir, done: true })),
    }))
    .filter((session) => session.sets.length > 0)
    .slice(0, limit)
}

/** Allenamenti chiusi in automatico e ancora da confermare, i più recenti prima. */
export async function listDraftSessions(): Promise<SessionListItem[]> {
  return listRecentSessions(30, 'auto_closed_draft')
}

/** Conferma una bozza: diventa un allenamento normale e conta nelle statistiche. */
export async function confirmDraftSession(id: string): Promise<void> {
  const { error } = await getSupabase().from('workout_sessions').update({ status: 'completed' }).eq('id', id).eq('status', 'auto_closed_draft')
  throwIfError(error)
}

/**
 * Gli allenamenti CONFERMATI (completed) con le date in `from`-`to`, con esercizi e serie: tre richieste in tutto, qualunque sia
 * il numero di sedute. Serve alla mappa del corpo e ai progressi (le bozze non entrano mai).
 */
export async function listCompletedSessions(from: string, to: string): Promise<Session[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('workout_sessions').select(SESSION_COLUMNS).eq('status', 'completed').gte('session_date', from).lte('session_date', to).order('started_at').limit(400)
  throwIfError(error)
  const sessions = (data ?? []) as SessionRow[]
  if (sessions.length === 0) return []
  const exercises = await supabase.from('workout_session_exercises').select(EXERCISE_COLUMNS).in('session_id', sessions.map((row) => row.id)).order('position').limit(5000)
  throwIfError(exercises.error)
  const exerciseRows = (exercises.data ?? []) as ExerciseRow[]
  const setRows: SetRow[] = []
  for (let start = 0; start < exerciseRows.length; start += IN_LIMIT) {
    const chunk = exerciseRows.slice(start, start + IN_LIMIT).map((row) => row.id)
    const result = await supabase.from('workout_sets').select(SET_COLUMNS).in('session_exercise_id', chunk).order('set_number').limit(10000)
    throwIfError(result.error)
    setRows.push(...((result.data ?? []) as SetRow[]))
  }
  return sessions.map((row) => toSession(row, exerciseRows.filter((exercise) => exercise.session_id === row.id), setRows))
}
