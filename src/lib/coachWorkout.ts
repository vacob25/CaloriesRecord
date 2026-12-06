import { effectiveExercise, type CoachExercise, type CoachProgram, type CoachSession, type EffectiveExercise } from './coachProgram'
import { normalizeText } from './search'
import { shiftRir } from './progression'
import type { EquipmentKey, Exercise, MuscleKey } from './exercises'
import { prefillSets, lastKey, type LastTime, type Session, type SessionExercise } from './workoutSession'

// Dalla scheda del coach a un allenamento di Palestra (ADR-095). Logica pura: la seduta e la settimana scelte diventano una
// sessione con serie, ripetizioni e recupero di quella settimana (varianti e scarico compresi). Tutti i numeri vengono dal file
// della scheda; qui si fa solo la traduzione di testi come "6-8" o "2'30\"-3'" nei campi della sessione.

const NAME_MAX = 80
const EXERCISE_NOTE_MAX = 500
const SESSION_NOTE_MAX = 1000
const REST_MIN_SECONDS = 5
const REST_MAX_SECONDS = 1800
const REPS_MAX = 100

/** "6-8" → 6–8, "3" → 3–3, "12–15" → 12–15. Testi senza numeri (es. "a cedimento") → null. */
export function parseCoachReps(text: string): { min: number; max: number | null } | null {
  const match = /(\d+)\s*(?:[-–—]\s*(\d+))?/.exec(text)
  if (!match) return null
  const min = Number(match[1])
  const max = match[2] === undefined ? null : Number(match[2])
  if (min < 1 || min > REPS_MAX || (max !== null && (max < min || max > REPS_MAX))) return null
  return { min, max: max === min ? null : max }
}

/** Primo tempo di recupero scritto: `2'30"-3'` → 150, `1' a coppia` → 60, `90"` → 90. Nessun tempo riconoscibile → null. */
export function parseCoachRest(text: string): number | null {
  const match = /(\d+)\s*'\s*(?:(\d+)\s*")?|(\d+)\s*"/.exec(text)
  if (!match) return null
  const seconds = match[3] !== undefined ? Number(match[3]) : Number(match[1]) * 60 + Number(match[2] ?? 0)
  return seconds >= REST_MIN_SECONDS && seconds <= REST_MAX_SECONDS ? seconds : null
}

/** Gruppo del file della scheda → gruppi dell'app (quelli dell'app sono più grossolani: tre tipi di spalle diventano "spalle"). */
const MUSCLE_MAP: Record<string, MuscleKey[]> = {
  quadricipiti: ['quadriceps'],
  femorali: ['hamstrings'],
  glutei: ['glutes'],
  polpacci: ['calves'],
  addome: ['abdominals'],
  petto: ['chest'],
  dorso: ['lats'],
  deltoidi_anteriori: ['shoulders'],
  spalle_laterali: ['shoulders'],
  deltoidi_posteriori: ['shoulders'],
  tricipiti: ['triceps'],
  bicipiti: ['biceps'],
  salti: ['quadriceps', 'calves'],
}
export const coachMuscles = (key: string): MuscleKey[] => MUSCLE_MAP[key] ?? ['quadriceps']

/** Attrezzo dedotto dal nome (il file non lo dice): serve solo se l'esercizio non esiste ancora nell'elenco. */
export function guessEquipment(name: string): EquipmentKey {
  const text = normalizeText(name)
  if (/\b(cavo|cavi|cable)\b/.test(text)) return 'cable'
  if (/\b(macchina|pressa|hack|pec deck|leg extension|leg curl|chest press|shoulder press|lat machine|low row)\b/.test(text)) return 'machine'
  if (/\b(manubri|manubrio|martello|spider)\b/.test(text)) return 'dumbbell'
  if (/\b(bilanciere|stacco)\b/.test(text)) return 'barbell'
  if (/\b(trazioni|salto|box jump|rialzi|crunch)\b/.test(text)) return 'bodyweight'
  return 'other'
}

/** Un esercizio della seduta, con i valori della settimana scelta già tradotti nei campi della sessione. */
export interface PlannedExercise {
  coachId: string
  /** Lettera della superserie del piano. */
  supersetGroup: string | null
  /** Gruppo muscolare del piano (chiave del file della scheda): su questo si contano le serie dirette. */
  planMuscle: string
  name: string
  sets: number
  repsMin: number | null
  repsMax: number | null
  restSeconds: number | null
  equipment: EquipmentKey
  primaryMuscles: MuscleKey[]
  note: string
}

function prescriptionNote(item: EffectiveExercise, session: CoachSession, matchReason: string | null = null): string {
  const { exercise } = item
  const parts: string[] = []
  const rir = item.rir.trim()
  if (rir !== '' && rir !== '—') parts.push(`RIR ${rir}`)
  if (item.weekRir && item.weekRir !== rir) parts.push(`RIR di settimana ${item.weekRir}`)
  if (exercise.tempo.trim() !== '') parts.push(`Tempo ${exercise.tempo}`)
  if (exercise.rest.trim() !== '') parts.push(`Recupero ${exercise.rest}`)
  if (exercise.superset) {
    const partner = session.exercises.filter((other) => other.superset === exercise.superset && other.id !== exercise.id)
    parts.push(`Superserie ${exercise.superset}${partner.length > 0 ? ` con ${partner.map((other) => other.order).join(', ')}` : ''}`)
  }
  if (matchReason) parts.push(matchReason)
  if (item.deloaded) parts.push(`Scarico: ${item.baseSets}→${item.sets} serie`)
  if (exercise.modifiers.length > 0) parts.push(exercise.modifiers.join(', '))
  if (exercise.alternative) parts.push(`Alternativa: ${exercise.alternative}`)
  if (exercise.notes.trim() !== '') parts.push(exercise.notes.trim())
  const text = parts.join(' · ')
  return text.length > EXERCISE_NOTE_MAX ? `${text.slice(0, EXERCISE_NOTE_MAX - 1)}…` : text
}

/** Gli esercizi della seduta nella settimana scelta, nell'ordine della scheda. */
export function planCoachSession(program: CoachProgram, session: CoachSession, weekNumber: number, matchRuleId: string | null = null): PlannedExercise[] {
  const rule = matchRuleId ? program.matchRules.find((candidate) => candidate.id === matchRuleId && candidate.sessionId === session.id) : undefined
  return session.exercises.map((exercise: CoachExercise) => {
    const base = effectiveExercise(program, exercise, weekNumber)
    const adjustment = rule?.adjustments.find((candidate) => candidate.exerciseId === exercise.id)
    // Partita dura (ADR-098): il RIR si sposta e/o le serie cambiano, e il motivo si vede nella nota. Numeri dalla scheda, non dall'app.
    const item = adjustment
      ? {
          ...base,
          rir: adjustment.rirDelta ? shiftRir(base.rir, adjustment.rirDelta) : base.rir,
          weekRir: base.weekRir && adjustment.rirDelta ? shiftRir(base.weekRir, adjustment.rirDelta) : base.weekRir,
          sets: adjustment.sets ?? base.sets,
        }
      : base
    const reps = parseCoachReps(item.reps)
    const name = item.name.length > NAME_MAX ? item.name.slice(0, NAME_MAX) : item.name
    return {
      coachId: exercise.id,
      supersetGroup: exercise.superset ?? null,
      planMuscle: exercise.muscle,
      name,
      sets: Math.min(Math.max(item.sets, 1), 20),
      repsMin: reps?.min ?? null,
      repsMax: reps?.max ?? null,
      restSeconds: parseCoachRest(exercise.rest),
      equipment: guessEquipment(item.name),
      primaryMuscles: coachMuscles(exercise.muscle),
      note: prescriptionNote(item, session, adjustment && rule ? `${rule.hardLabel}${adjustment.sets !== undefined ? `: ${base.sets}→${adjustment.sets} serie` : ''}${adjustment.rirDelta ? `, RIR ${adjustment.rirDelta > 0 ? '+' : ''}${adjustment.rirDelta}` : ''}` : null),
    }
  })
}

const withoutBrackets = (text: string) => text.replace(/\([^)]*\)/g, ' ')

/**
 * Esercizio già presente nell'elenco con lo stesso nome (senza maiuscole, accenti, né le note tra parentesi). Solo uguaglianza esatta:
 * una somiglianza "a occhio" rischia di legare la scheda a un esercizio diverso e di falsare l'"ultima volta".
 */
export function matchExercise(name: string, list: readonly Exercise[]): Exercise | null {
  const wanted = [normalizeText(name), normalizeText(withoutBrackets(name))]
  const names = (exercise: Exercise) => [exercise.name, exercise.catalogName ?? '', exercise.nameEn ?? ''].filter(Boolean).map(normalizeText)
  const visible = list.filter((exercise) => !exercise.isHidden)
  for (const target of wanted) {
    const hit = visible.find((exercise) => names(exercise).includes(target))
    if (hit) return hit
  }
  return null
}

/** Come ritrovare l'esercizio per l'"ultima volta"; `exercise` è l'esercizio dell'elenco, se già c'era. */
export interface ResolvedExercise {
  catalogId: string | null
  userExerciseId: string | null
  exercise: Exercise | null
}

export interface BuildCoachSessionInput {
  id: string
  date: string
  now: string
  program: CoachProgram
  session: CoachSession
  week: number
  planned: readonly PlannedExercise[]
  /** Parallelo a `planned`. */
  resolved: readonly ResolvedExercise[]
  last: ReadonlyMap<string, LastTime>
  /** Etichetta della regola partita applicata ("Partita molto dura"), per ricordarla nella nota. */
  matchLabel?: string | null
}

/** La sessione di Palestra per la seduta del coach: nome "Blocco · S3", giorno "Lunedì · Gambe", riscaldamento e defaticamento nella nota. */
export function buildCoachSession(input: BuildCoachSessionInput, newId: () => string): Session {
  const exercises: SessionExercise[] = input.planned.map((item, position) => {
    const ref = input.resolved[position]
    const known = ref?.exercise ?? null
    const catalogId = ref?.catalogId ?? null
    const userExerciseId = ref?.userExerciseId ?? null
    return {
      id: newId(),
      position,
      name: item.name,
      equipment: known?.equipment ?? item.equipment,
      primaryMuscles: known?.primaryMuscles ?? item.primaryMuscles,
      secondaryMuscles: known?.secondaryMuscles ?? [],
      catalogId,
      userExerciseId,
      plannedSets: item.sets,
      plannedRepsMin: item.repsMin,
      plannedRepsMax: item.repsMax,
      plannedRestSeconds: item.restSeconds,
      status: 'todo',
      note: item.note,
      supersetGroup: item.supersetGroup,
      planExerciseId: item.coachId,
      planMuscle: item.planMuscle,
      sets: prefillSets({ sets: item.sets, repsMin: item.repsMin, repsPerSet: [], weightsKg: [] }, input.last.get(lastKey({ catalogId, userExerciseId })), newId),
    }
  })
  const note = [...(input.matchLabel ? [`${input.matchLabel}: carichi più prudenti oggi`] : []), `Riscaldamento: ${input.session.warmup}`, `Defaticamento: ${input.session.cooldown}`].join('\n')
  return {
    id: input.id,
    date: input.date,
    startedAt: input.now,
    endedAt: null,
    planId: null,
    dayId: null,
    planName: `${input.program.title} · S${input.week}`.slice(0, 80),
    dayName: `${input.session.dayLabel} · ${input.session.title}`,
    note: note.length > SESSION_NOTE_MAX ? `${note.slice(0, SESSION_NOTE_MAX - 1)}…` : note,
    status: 'active',
    lastActivityAt: input.now,
    pauses: [],
    planKey: input.program.id,
    planSessionId: input.session.id,
    weekIndex: input.week,
    exercises,
  }
}
