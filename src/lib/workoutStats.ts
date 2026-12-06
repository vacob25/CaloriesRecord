import type { MuscleKey } from './exercises'
import type { Session, SessionExercise, SessionSet } from './workoutSession'

// Statistiche dell'allenamento (Gym V2, ADR-097). Funzioni pure sui dati della sessione: serie dirette per muscolo, volume,
// e1RM, miglior serie, record, settimana del blocco. Contano solo gli allenamenti CONFERMATI (`completed`): le bozze della
// chiusura automatica e quelli in corso non entrano in statistiche, record e mappa del corpo.

/** Serie di lavoro fatta: spuntata e non di riscaldamento. */
export const isWorkSet = (set: SessionSet): boolean => set.done && set.kind !== 'warmup'

export const countsInStats = (session: Session): boolean => session.status === 'completed'

/** Volume di una serie in kg × ripetizioni (0 se manca il peso o le ripetizioni). */
export const setVolume = (set: Pick<SessionSet, 'weightKg' | 'reps'>): number => (set.weightKg !== null && set.reps !== null && set.weightKg > 0 && set.reps > 0 ? set.weightKg * set.reps : 0)

/** Volume (kg × rip.) delle serie di lavoro fatte di un esercizio, di una sessione o di un insieme di sessioni. */
export const exerciseVolume = (exercise: Pick<SessionExercise, 'sets'>): number => exercise.sets.filter(isWorkSet).reduce((sum, set) => sum + setVolume(set), 0)
export const sessionVolumeKg = (session: Pick<Session, 'exercises'>): number => session.exercises.reduce((sum, exercise) => sum + exerciseVolume(exercise), 0)

/**
 * Massimale stimato con la formula di Epley: peso × (1 + rip. / 30). Con una sola ripetizione è il peso stesso.
 * Oltre le 12 ripetizioni la stima è poco affidabile: viene calcolata lo stesso, sta a chi la mostra dirlo.
 */
export function e1rm(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || reps === null || weightKg <= 0 || reps < 1) return null
  const value = reps === 1 ? weightKg : weightKg * (1 + reps / 30)
  return Math.round(value * 10) / 10
}

/** La miglior serie di lavoro: e1RM più alto; a parità, più peso; a parità ancora, più ripetizioni. */
export function bestSet(sets: readonly SessionSet[]): SessionSet | null {
  let best: SessionSet | null = null
  let bestValue = -1
  for (const set of sets) {
    const value = isWorkSet(set) ? e1rm(set.weightKg, set.reps) : null
    if (value === null) continue
    const better = value > bestValue || (value === bestValue && best !== null && ((set.weightKg ?? 0) > (best.weightKg ?? 0) || ((set.weightKg ?? 0) === (best.weightKg ?? 0) && (set.reps ?? 0) > (best.reps ?? 0))))
    if (better) {
      best = set
      bestValue = value
    }
  }
  return best
}

export type RecordKind = 'weight' | 'reps' | 'e1rm'

/**
 * Record battuti da una serie rispetto alle serie di lavoro dello stesso esercizio fatte prima:
 * `weight` = più peso di sempre; `reps` = più ripetizioni a parità di peso (solo se quel peso era già stato usato);
 * `e1rm` = massimale stimato più alto. Senza storico non c'è nulla da battere: nessun record.
 */
export function detectRecords(history: readonly SessionSet[], set: SessionSet): RecordKind[] {
  if (!isWorkSet(set) || set.weightKg === null || set.reps === null || set.weightKg <= 0 || set.reps < 1) return []
  const before = history.filter((item) => isWorkSet(item) && item.weightKg !== null && item.reps !== null && item.weightKg > 0 && item.reps >= 1)
  if (before.length === 0) return []
  const records: RecordKind[] = []
  if (set.weightKg > Math.max(...before.map((item) => item.weightKg ?? 0))) records.push('weight')
  const sameWeight = before.filter((item) => item.weightKg === set.weightKg)
  if (sameWeight.length > 0 && set.reps > Math.max(...sameWeight.map((item) => item.reps ?? 0))) records.push('reps')
  const value = e1rm(set.weightKg, set.reps)
  const bestBefore = Math.max(...before.map((item) => e1rm(item.weightKg, item.reps) ?? 0))
  if (value !== null && value > bestBefore) records.push('e1rm')
  return records
}

export interface DateRange {
  /** 'YYYY-MM-DD' inclusi (giorni locali, regola 6). */
  from: string
  to: string
}

const inRange = (session: Session, range: DateRange): boolean => session.date >= range.from && session.date <= range.to

/**
 * Chiave del muscolo di un esercizio per le serie dirette: il muscolo del piano se c'è (es. "spalle_laterali"), altrimenti il
 * primo muscolo primario dell'esercizio (chiavi dell'app, es. "chest").
 */
export const directKey = (exercise: Pick<SessionExercise, 'planMuscle' | 'primaryMuscles'>): string | null => exercise.planMuscle ?? exercise.primaryMuscles[0] ?? null

/**
 * Serie dirette per muscolo nell'intervallo: ogni serie di lavoro fatta vale 1 per il muscolo primario dell'esercizio
 * (modello del coach). Non conta i riscaldamenti né gli allenamenti non confermati.
 */
export function directSets(sessions: readonly Session[], range: DateRange): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const session of sessions) {
    if (!countsInStats(session) || !inRange(session, range)) continue
    for (const exercise of session.exercises) {
      const key = directKey(exercise)
      if (key === null) continue
      const count = exercise.sets.filter(isWorkSet).length
      if (count > 0) totals[key] = (totals[key] ?? 0) + count
    }
  }
  return totals
}

/** Serie "indirette": quelle che lavorano un muscolo secondario. Si tracciano a parte e NON contano nel target. */
export function secondarySets(sessions: readonly Session[], range: DateRange): Partial<Record<MuscleKey, number>> {
  const totals: Partial<Record<MuscleKey, number>> = {}
  for (const session of sessions) {
    if (!countsInStats(session) || !inRange(session, range)) continue
    for (const exercise of session.exercises) {
      const count = exercise.sets.filter(isWorkSet).length
      if (count === 0) continue
      for (const muscle of exercise.secondaryMuscles) totals[muscle] = (totals[muscle] ?? 0) + count
    }
  }
  return totals
}

/** Numero della settimana del blocco (1-based) per una data, o null se è fuori dal blocco. Le settimane sono quelle del file della scheda. */
export function blockWeek(weeks: readonly { number: number; startDate: string; endDate: string }[], date: string): number | null {
  return weeks.find((week) => date >= week.startDate && date <= week.endDate)?.number ?? null
}
