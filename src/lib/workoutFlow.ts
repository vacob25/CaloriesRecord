import type { EquipmentKey, Exercise, MuscleKey } from './exercises'
import { type LastTime, type Session, type SessionExercise, type SessionSet } from './workoutSession'

// Svolgimento dell'allenamento attivo (Gym V2, ADR-098): superserie alternate, recupero, guida del tempo, sostituzione e riordino.
// Tutto puro; il tempo entra come `now`.

export interface SetSlot {
  exerciseId: string
  setId: string
}

/**
 * Ordine in cui si fanno le serie. Esercizi da soli: nell'ordine. Superserie (stessa lettera, di seguito): a1, b1, a2, b2…;
 * se un esercizio ha meno serie (calf 4, crunch 3) finito quello l'altro continua da solo.
 */
export function setSequence(exercises: readonly SessionExercise[]): SetSlot[] {
  const slots: SetSlot[] = []
  let index = 0
  while (index < exercises.length) {
    const first = exercises[index]!
    const group = first.supersetGroup === null ? [first] : exercises.slice(index).filter((item, offset) => item.supersetGroup === first.supersetGroup && (offset === 0 || exercises[index + offset - 1]!.supersetGroup === first.supersetGroup))
    const rounds = Math.max(...group.map((exercise) => exercise.sets.length))
    for (let round = 0; round < rounds; round++) {
      for (const exercise of group) {
        const set = exercise.sets[round]
        if (set) slots.push({ exerciseId: exercise.id, setId: set.id })
      }
    }
    index += group.length
  }
  return slots
}

/** La prossima serie da fare (la prima non spuntata nell'ordine, esercizi saltati esclusi), o null se è tutto fatto. */
export function nextSlot(session: Pick<Session, 'exercises'>): SetSlot | null {
  const skipped = new Set(session.exercises.filter((exercise) => exercise.status === 'skipped').map((exercise) => exercise.id))
  const done = new Set(session.exercises.flatMap((exercise) => exercise.sets.filter((set) => set.done).map((set) => set.id)))
  return setSequence(session.exercises).find((slot) => !skipped.has(slot.exerciseId) && !done.has(slot.setId)) ?? null
}

export interface RestState {
  /** Istante (ISO) in cui il recupero è partito: la serie spuntata più di recente. */
  since: string
  /** Secondi di recupero previsti; null se il piano non li dice o se si passa subito all'altro esercizio della superserie. */
  targetSeconds: number | null
  /** true = a metà superserie: niente recupero, si fa subito l'altro esercizio. */
  nextImmediately: boolean
  exerciseId: string
}

/**
 * Stato del recupero dall'ultima serie spuntata. In una superserie il recupero c'è solo a fine coppia: dopo la serie di "a" si
 * passa a "b" senza pausa; dopo "b" (o dopo una serie di un esercizio rimasto da solo) si recupera.
 */
export function restState(session: Pick<Session, 'exercises'>): RestState | null {
  let latest: { exercise: SessionExercise; set: SessionSet; at: number } | null = null
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      if (!set.done || !set.completedAt) continue
      const at = Date.parse(set.completedAt)
      if (!Number.isNaN(at) && (latest === null || at >= latest.at)) latest = { exercise, set, at }
    }
  }
  if (!latest) return null
  const { exercise, set } = latest
  const index = exercise.sets.findIndex((item) => item.id === set.id)
  const partners = exercise.supersetGroup === null ? [] : session.exercises.filter((other) => other.id !== exercise.id && other.supersetGroup === exercise.supersetGroup && other.status !== 'skipped')
  const partnerPending = partners.some((other) => other.sets.some((item, position) => position <= index && !item.done))
  return {
    since: set.completedAt!,
    targetSeconds: partnerPending ? null : exercise.plannedRestSeconds,
    nextImmediately: partnerPending,
    exerciseId: exercise.id,
  }
}

/** Secondi rimasti (≥ 0) o trascorsi oltre il previsto: `remaining` positivo = manca ancora, 0 = finito. Calcolato da orari. */
export function restClock(state: RestState, now: string, extraSeconds: number): { elapsed: number; remaining: number | null; done: boolean } {
  const elapsed = Math.max(0, Math.floor((Date.parse(now) - Date.parse(state.since)) / 1000))
  if (state.targetSeconds === null) return { elapsed, remaining: null, done: false }
  const remaining = Math.max(0, state.targetSeconds + extraSeconds - elapsed)
  return { elapsed, remaining, done: remaining === 0 }
}

// ── Guida del tempo (es. 3-1-X) ───────────────────────────────────────────────────────────────────────────────────────

export interface TempoPhase {
  label: string
  /** Secondi; null = "X", il più veloce possibile (esplosivo). */
  seconds: number | null
}

const TEMPO_LABELS: Record<number, string[]> = {
  3: ['Scendi', 'Pausa in basso', 'Spingi'],
  4: ['Scendi', 'Pausa in basso', 'Spingi', 'Pausa in alto'],
}

/** "3-1-X" → fasi con nome; "2-0-1-1" → quattro fasi. Testo non riconosciuto (es. "Esplosivo") → null. */
export function parseTempo(text: string): TempoPhase[] | null {
  const parts = text.trim().split('-')
  if (!(parts.length === 3 || parts.length === 4) || !parts.every((part) => /^(\d{1,2}|[xX])$/.test(part))) return null
  const labels = TEMPO_LABELS[parts.length]!
  return parts.map((part, index) => ({ label: labels[index]!, seconds: /^[xX]$/.test(part) ? null : Number(part) }))
}

/** Istanti (secondi dall'inizio della ripetizione) in cui cambia fase: servono al segnale sonoro. La fase "X" non dura (esplosiva). */
export function tempoCues(phases: readonly TempoPhase[]): number[] {
  const cues: number[] = []
  let at = 0
  for (const phase of phases) {
    cues.push(at)
    at += phase.seconds ?? 0
  }
  return cues
}

// ── Riordino e sostituzione ───────────────────────────────────────────────────────────────────────────────────────────

/** Sposta un esercizio su (−1) o giù (+1). Ai bordi non cambia nulla. Le posizioni si rinumerano. */
export function moveExercise(session: Session, exerciseId: string, direction: -1 | 1): Session {
  const index = session.exercises.findIndex((exercise) => exercise.id === exerciseId)
  const target = index + direction
  if (index < 0 || target < 0 || target >= session.exercises.length) return session
  const list = [...session.exercises]
  ;[list[index], list[target]] = [list[target]!, list[index]!]
  return { ...session, exercises: list.map((exercise, position) => ({ ...exercise, position })) }
}

export interface Replacement {
  name: string
  equipment: EquipmentKey
  primaryMuscles: MuscleKey[]
  secondaryMuscles: MuscleKey[]
  catalogId: string | null
  userExerciseId: string | null
}

export const replacementFrom = (exercise: Exercise): Replacement => ({
  name: exercise.name,
  equipment: exercise.equipment,
  primaryMuscles: exercise.primaryMuscles,
  secondaryMuscles: exercise.secondaryMuscles,
  catalogId: exercise.catalogId,
  userExerciseId: exercise.catalogId ? null : exercise.userExerciseId,
})

const SUBSTITUTION_PREFIX = 'Sostituito: '

/**
 * Attrezzo occupato: l'esercizio diventa un altro (nome, attrezzo, muscoli, riferimento) ma resta quello del piano (`planExerciseId`,
 * `planMuscle`, serie previste), quindi le serie dirette contano uguale. La sostituzione si registra nella nota ("Sostituito: Hack squat → Pressa 45°").
 * Le serie non ancora fatte ripartono dai pesi dell'ultima volta del nuovo esercizio (o vuoti); quelle già fatte restano.
 */
export function substituteExercise(session: Session, exerciseId: string, replacement: Replacement, last: LastTime | undefined): Session {
  return {
    ...session,
    exercises: session.exercises.map((exercise) => {
      if (exercise.id !== exerciseId) return exercise
      const work = (last?.sets ?? []).filter((set) => set.kind !== 'warmup')
      const original = exercise.note.startsWith(SUBSTITUTION_PREFIX) ? (exercise.note.slice(SUBSTITUTION_PREFIX.length).split(' → ')[0] ?? exercise.name) : exercise.name
      const lines = exercise.note.split('\n').filter((line) => !line.startsWith(SUBSTITUTION_PREFIX))
      return {
        ...exercise,
        name: replacement.name.slice(0, 80),
        equipment: replacement.equipment,
        primaryMuscles: replacement.primaryMuscles,
        secondaryMuscles: replacement.secondaryMuscles,
        catalogId: replacement.catalogId,
        userExerciseId: replacement.userExerciseId,
        note: [`${SUBSTITUTION_PREFIX}${original} → ${replacement.name}`, ...lines].join('\n').slice(0, 500),
        sets: exercise.sets.map((set, index) => (set.done ? set : { ...set, weightKg: work[index]?.weightKg ?? work[work.length - 1]?.weightKg ?? null, reps: work[index]?.reps ?? set.reps })),
      }
    }),
  }
}


/**
 * Appena spuntata una serie, la serie dopo dello stesso esercizio (dello stesso tipo e ancora da fare) riprende peso e ripetizioni
 * che le mancano: senza storico non si riscrivono a ogni serie. Valori già presenti (dalla scheda o dall'ultima volta) restano.
 */
export function carryForward(sets: readonly SessionSet[], doneSetId: string): { setId: string; patch: { weightKg?: number; reps?: number } } | null {
  const index = sets.findIndex((set) => set.id === doneSetId)
  const source = sets[index]
  const next = sets.slice(index + 1).find((set) => !set.done && set.kind === source?.kind)
  if (!source || !next) return null
  const patch: { weightKg?: number; reps?: number } = {}
  if (next.weightKg === null && source.weightKg !== null) patch.weightKg = source.weightKg
  if (next.reps === null && source.reps !== null) patch.reps = source.reps
  return Object.keys(patch).length > 0 ? { setId: next.id, patch } : null
}
