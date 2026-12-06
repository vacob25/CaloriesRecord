import { effectiveExercise, type CoachProgram } from '../../lib/coachProgram'
import { parseRirMin } from '../../lib/progression'
import type { Session, SessionExercise } from '../../lib/workoutSession'

/** I dati dell'esercizio nella scheda del coach (tempo, perché, RIR…), se l'allenamento viene da una scheda e questa c'è ancora. */
export interface PlanInfo {
  tempo: string
  why: string
  notes: string
  rir: string
  weekRir: string | null
  rirMin: number | null
  alternatives: string[]
}

const splitAlternatives = (text: string | undefined): string[] =>
  (text ?? '')
    .split(/\s+o\s+|\s*\/\s*|\s*,\s*/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))

export function planInfo(program: CoachProgram | null, session: Session, exercise: SessionExercise): PlanInfo | null {
  if (!program || !session.planSessionId || !exercise.planExerciseId || session.weekIndex === null) return null
  const coachSession = program.sessions.find((item) => item.id === session.planSessionId)
  const coachExercise = coachSession?.exercises.find((item) => item.id === exercise.planExerciseId)
  if (!coachExercise) return null
  const effective = effectiveExercise(program, coachExercise, session.weekIndex)
  return {
    tempo: coachExercise.tempo,
    why: coachExercise.why,
    notes: coachExercise.notes,
    rir: effective.rir,
    weekRir: effective.weekRir,
    rirMin: parseRirMin(effective.weekRir ?? effective.rir),
    alternatives: splitAlternatives(coachExercise.alternative),
  }
}
