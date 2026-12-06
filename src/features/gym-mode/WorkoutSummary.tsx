import { useQueries } from '@tanstack/react-query'

import { cardClass } from '../../components/ui'
import { fetchExerciseHistory } from '../../data/workoutSessions'
import type { CoachProgram } from '../../lib/coachProgram'
import { QUERY_STALE_LONG_MS } from '../../lib/constants'
import { formatNumber } from '../../lib/numbers'
import { lastKey, summarizeSession, type Session, type SessionSet } from '../../lib/workoutSession'
import { detectRecords, directKey, isWorkSet, sessionVolumeKg } from '../../lib/workoutStats'
import { MiniBodyMap } from './BodyMapPanel'
import { buildBodyMap, targetsOf } from '../../lib/bodyMap'
import { Stat } from './ui'

/**
 * Riepilogo a fine allenamento: durata, volume, serie per muscolo contro il target settimanale, record, note.
 * I record si ricalcolano dallo storico degli allenamenti confermati precedenti (nessun dato in più sul database).
 */
export function WorkoutSummary({ session, program }: { session: Session; program: CoachProgram | null }) {
  const summary = summarizeSession(session, session.endedAt ?? session.startedAt)
  const volume = sessionVolumeKg(session)

  const histories = useQueries({
    queries: session.exercises.map((exercise) => ({
      queryKey: ['workout_sessions', 'history', session.id, lastKey(exercise)],
      queryFn: () => fetchExerciseHistory(exercise, session.id, 10),
      enabled: exercise.catalogId !== null || exercise.userExerciseId !== null,
      staleTime: QUERY_STALE_LONG_MS,
    })),
  })
  const records = session.exercises.flatMap((exercise, index) => {
    const before: SessionSet[] = (histories[index]?.data ?? []).flatMap((item) => item.sets.map((set, position) => ({ id: `${item.date}-${position}`, number: position + 1, kind: set.kind, weightKg: set.weightKg, reps: set.reps, done: true, completedAt: item.date, rir: set.rir, note: '', pain: false })))
    return exercise.sets.filter(isWorkSet).flatMap((set) => (detectRecords(before, set).length > 0 ? [{ exercise: exercise.name, set }] : []))
  })

  const perMuscle = new Map<string, number>()
  for (const exercise of session.exercises) {
    const key = directKey(exercise)
    const count = exercise.sets.filter(isWorkSet).length
    if (key && count > 0) perMuscle.set(key, (perMuscle.get(key) ?? 0) + count)
  }
  const targets = new Map(program?.weeklyTargets.map((target) => [target.muscle, target]) ?? [])
  const pain = session.exercises.flatMap((exercise) => exercise.sets.filter((set) => set.pain).map((set) => `${exercise.name} (serie ${set.number})`))

  return (
    <div className="space-y-3">
      <section aria-label="Riepilogo" className={`${cardClass} border border-line p-4`}>
        <h2 className="text-[17px] font-extrabold">Allenamento concluso</h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Stat value={String(summary.minutes)} label="minuti" />
          <Stat value={String(summary.workSets)} label="serie di lavoro" />
          <Stat value={volume >= 1000 ? `${formatNumber(volume / 1000, 1)} t` : `${formatNumber(volume, 0)} kg`} label="volume" />
        </div>
        {summary.exercisesSkipped > 0 && <p className="mt-3 rounded-button border-l-4 border-ink bg-bg p-3 text-[14px] font-semibold">Saltati: {summary.skippedNames.join(', ')}</p>}
      </section>

      <section aria-label="Muscoli di oggi" className={`${cardClass} border border-line p-4`}>
        <h2 className="text-[17px] font-extrabold">Muscoli di oggi</h2>
        <div className="mx-auto mt-2 max-w-[300px]">
          <MiniBodyMap data={buildBodyMap([session], { from: session.date, to: session.date }, targetsOf(program), 1)} caption="Colore: quanto di questo muscolo hai coperto rispetto al target della settimana" />
        </div>
      </section>

      {perMuscle.size > 0 && (
        <section aria-label="Serie per muscolo" className={`${cardClass} border border-line p-4`}>
          <h2 className="text-[17px] font-extrabold">Serie per muscolo</h2>
          <ul className="mt-2 space-y-1 text-[15px]">
            {[...perMuscle.entries()].map(([key, count]) => {
              const target = targets.get(key)
              return (
                <li key={key} className="flex justify-between gap-3">
                  <span>{target?.label ?? key}</span>
                  <span className="font-bold tabular-nums">
                    {count}
                    {target ? <span className="font-normal text-muted"> · target sett. {target.sets}</span> : null}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {records.length > 0 && (
        <section aria-label="Record" className={`${cardClass} border border-green p-4`}>
          <h2 className="text-[17px] font-extrabold">🏆 Record</h2>
          <ul className="mt-2 space-y-1 text-[15px]">
            {records.map(({ exercise, set }) => (
              <li key={set.id}>
                {exercise}: {formatNumber(set.weightKg ?? 0, 1)} kg × {set.reps}
              </li>
            ))}
          </ul>
        </section>
      )}

      {pain.length > 0 && (
        <p className="rounded-button border-l-4 border-amber bg-raised p-3 text-[14px] font-semibold">⚠︎ Dolore segnalato: {pain.join(', ')}</p>
      )}
      {session.note && <p className="whitespace-pre-line rounded-button bg-raised p-3 text-[14px] text-ink-2">{session.note}</p>}
    </div>
  )
}
