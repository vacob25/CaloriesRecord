import { useMemo } from 'react'

import { useCoachCheckins, useCompletedSessions, useWeights } from '../../../data/queries'
import type { CoachProgram } from '../../../lib/coachProgram'
import { addDays } from '../../../lib/dates'
import { adherence, buildSignals, exerciseSeries, weeklyProgression } from '../../../lib/progress'

/** Tutto ciò che serve ai Progressi, calcolato una volta: allenamenti confermati (180 giorni), pesate, check-in. */
export function useProgressData(program: CoachProgram | null, today: string) {
  const sessions = useCompletedSessions(addDays(today, -180), today)
  const weights = useWeights(addDays(today, -35))
  const checkins = useCoachCheckins(program?.id ?? '')
  const { data: sessionData, isPending, isError, error, refetch } = sessions
  const weightData = weights.data
  const checkinData = checkins.data
  return useMemo(() => {
    const list = sessionData ?? []
    const series = exerciseSeries(list)
    const adh = program ? adherence(program, list, today) : null
    const progression = program ? weeklyProgression(series, program.weeks, today) : []
    const signals = program ? buildSignals({ program, series, weights: weightData ?? [], checkins: checkinData ?? [], missed: adh?.missed ?? [], sessions: list, today }) : []
    return { sessions: list, series, adherence: adh, progression, signals, isPending, isError, error, refetch: () => void refetch() }
  }, [sessionData, isPending, isError, error, refetch, weightData, checkinData, program, today])
}

export type ProgressData = ReturnType<typeof useProgressData>
