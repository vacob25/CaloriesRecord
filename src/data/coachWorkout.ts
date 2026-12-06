import type { CoachProgram, CoachSession } from '../lib/coachProgram'
import { buildCoachSession, matchExercise, planCoachSession, type ResolvedExercise } from '../lib/coachWorkout'
import type { Exercise } from '../lib/exercises'
import { normalizeText } from '../lib/search'
import { createCustomExercise } from './exercises'
import { newId } from './ids'
import { fetchLastTimes, insertSession } from './workoutSessions'

export interface StartCoachInput {
  program: CoachProgram
  session: CoachSession
  week: number
  today: string
  exercises: readonly Exercise[]
  /** Regola "partita" scelta all'avvio (id in `matchRules`), se c'è. */
  matchRuleId?: string | null
}

/**
 * Crea e salva l'allenamento della seduta del coach nella settimana scelta, e restituisce l'id.
 * Gli esercizi che non sono ancora nell'elenco (nome uguale, ADR-095) si creano come esercizi personali: così "Ultima volta" e il
 * peso della volta prima funzionano anche per loro. Ogni nome si crea una volta sola, anche se compare in più punti della seduta.
 */
export async function startCoachSession({ program, session, week, today, exercises, matchRuleId = null }: StartCoachInput): Promise<string> {
  const planned = planCoachSession(program, session, week, matchRuleId)
  const created = new Map<string, string>()
  const resolved: ResolvedExercise[] = []
  for (const item of planned) {
    const known = matchExercise(item.name, exercises)
    if (known) {
      resolved.push({ catalogId: known.catalogId, userExerciseId: known.catalogId ? null : known.userExerciseId, exercise: known })
      continue
    }
    const key = normalizeText(item.name)
    let id = created.get(key)
    if (!id) {
      id = await createCustomExercise({ name: item.name, equipment: item.equipment, primaryMuscles: item.primaryMuscles, secondaryMuscles: [] })
      created.set(key, id)
    }
    resolved.push({ catalogId: null, userExerciseId: id, exercise: null })
  }
  const last = await fetchLastTimes(resolved)
  const built = buildCoachSession({ id: newId(), date: today, now: new Date().toISOString(), program, session, week, planned, resolved, last, matchLabel: matchRuleId ? (program.matchRules.find((rule) => rule.id === matchRuleId)?.hardLabel ?? null) : null }, newId)
  await insertSession(built)
  return built.id
}
