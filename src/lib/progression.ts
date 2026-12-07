import type { EquipmentKey } from './exercises'
import { isWorkSet } from './workoutStats'
import type { SessionSet, SetKind } from './workoutSession'

// Doppia progressione (ADR-098), dal testo del coach: "arrivi al massimo del range in tutte le serie, con il RIR giusto e tecnica
// pulita → la seduta dopo aumenti il carico e riparti dal basso del range"; "2 sedute di fila con ripetizioni in calo sugli stessi
// carichi → togli una serie e +1 RIR". I numeri (range, RIR) vengono dalla scheda; qui solo la regola.

/**
 * Gradino del carico per attrezzo, in kg: quanto si aggiunge quando si sale e di quanto si muovono gli stepper.
 * Sono valori PREDEFINITI dell'app, non del coach (il coach scrive "il peso successivo", "una piastrina", "+2,5-5 kg" senza dire
 * quanto): bilanciere +2,5 (il minimo dell'intervallo del coach). Modificabili nelle impostazioni della palestra (prompt 7).
 */
export const KG_STEP: Record<EquipmentKey, number> = {
  barbell: 2.5,
  ez_bar: 2.5,
  dumbbell: 2,
  cable: 2.5,
  machine: 5,
  kettlebell: 4,
  bodyweight: 1,
  bands: 1,
  ball: 1,
  plate: 2.5,
  other: 2.5,
}

/** Una serie di un allenamento passato (solo quanto serve alla progressione). */
export interface HistorySet {
  kind: SetKind
  weightKg: number | null
  reps: number | null
  rir: number | null
  done: boolean
}
export interface HistorySession {
  date: string
  sets: HistorySet[]
}

export interface PlannedRange {
  sets: number
  repsMin: number
  repsMax: number | null
  /** Il RIR minimo previsto (es. "3 → 2" → 2); null se il piano non lo dice. */
  rirMin: number | null
}

/** "3 → 2" → 2, "2-3" → 2, "3" → 3, "—" → null: il RIR più basso scritto nel piano. */
export function parseRirMin(text: string): number | null {
  const numbers = [...text.matchAll(/\d+/g)].map((match) => Number(match[0]))
  return numbers.length === 0 ? null : Math.min(...numbers)
}

/** Sposta ogni numero del RIR: "3 → 2" con +1 diventa "4 → 3". Testi senza numeri restano uguali. */
export const shiftRir = (text: string, delta: number): string => text.replace(/\d+/g, (value) => String(Math.max(0, Number(value) + delta)))

export type Suggestion =
  | { kind: 'increase'; weightKg: number; restartReps: number }
  | { kind: 'hold'; reason: string }
  | { kind: 'reduce'; setsDelta: -1; rirDelta: 1 }

const workSets = (sets: readonly HistorySet[] | readonly SessionSet[]) => (sets as readonly (HistorySet | SessionSet)[]).filter((set) => (set as SessionSet).kind !== undefined && isWorkSet(set as SessionSet))
const heaviest = (sets: readonly HistorySet[]): number => Math.max(0, ...sets.map((set) => set.weightKg ?? 0))
const totalRepsAt = (sets: readonly HistorySet[], weight: number): number => sets.filter((set) => (set.weightKg ?? 0) === weight).reduce((sum, set) => sum + (set.reps ?? 0), 0)

/**
 * Cosa fare la prossima volta, a fine esercizio.
 * - aumenta: tutte le serie previste fatte, ognuna al massimo del range e (se dichiarato) con RIR ≥ al minimo previsto; il carico sale di un gradino;
 * - mantieni: ripetizioni al massimo ma qualche serie più vicina al limite del previsto;
 * - riduci: ripetizioni in calo per due sedute di fila allo stesso carico (con questa e le due precedenti): −1 serie, +1 RIR.
 * `previous` = allenamenti confermati precedenti, dal più recente. Senza serie fatte a sufficienza → null (non si dice nulla).
 */
export function suggestProgression(input: { equipment: EquipmentKey; steps?: Record<EquipmentKey, number>; planned: PlannedRange; current: readonly HistorySet[]; previous: readonly HistorySession[] }): Suggestion | null {
  const done = workSets(input.current) as HistorySet[]
  if (done.length === 0 || done.length < input.planned.sets) return null
  const top = input.planned.repsMax ?? input.planned.repsMin
  const atTop = done.every((set) => (set.reps ?? 0) >= top)
  if (atTop) {
    const tooHard = input.planned.rirMin !== null && done.some((set) => set.rir !== null && set.rir < input.planned.rirMin!)
    if (tooHard) return { kind: 'hold', reason: 'Ripetizioni al massimo ma più vicino al limite del previsto: stesso carico.' }
    return { kind: 'increase', weightKg: Math.round((heaviest(done) + (input.steps ?? KG_STEP)[input.equipment]) * 10) / 10, restartReps: input.planned.repsMin }
  }
  const weight = heaviest(done)
  const now = totalRepsAt(done, weight)
  const [last, before] = input.previous
  if (last && before) {
    const lastReps = totalRepsAt(workSets(last.sets) as HistorySet[], weight)
    const beforeReps = totalRepsAt(workSets(before.sets) as HistorySet[], weight)
    if (lastReps > 0 && beforeReps > 0 && now < lastReps && lastReps < beforeReps) return { kind: 'reduce', setsDelta: -1, rirDelta: 1 }
  }
  return null
}

/**
 * Carico e ripetizioni di partenza per un esercizio: se l'ultima volta soddisfaceva la regola dell'aumento, si parte dal carico
 * nuovo e dal basso del range; altrimenti null (si usa l'ultima volta com'è).
 */
export function progressedStart(input: { equipment: EquipmentKey; steps?: Record<EquipmentKey, number>; planned: PlannedRange; previous: readonly HistorySession[] }): { weightKg: number; reps: number } | null {
  const [last, ...older] = input.previous
  if (!last) return null
  const suggestion = suggestProgression({ equipment: input.equipment, steps: input.steps, planned: input.planned, current: last.sets, previous: older })
  return suggestion?.kind === 'increase' ? { weightKg: suggestion.weightKg, reps: suggestion.restartReps } : null
}
