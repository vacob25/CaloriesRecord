import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { ScreenHeader } from '../../components/ScreenHeader'
import { ErrorState, FormMessage, ListSkeleton } from '../../components/States'
import { cardClass, dangerButtonClass, inputClass } from '../../components/ui'
import { errorMessage } from '../../data/dbErrors'
import { useCoachPrograms, useExercises } from '../../data/queries'
import { useSessionEditor } from '../../data/useSessionEditor'
import { fetchLastTimes } from '../../data/workoutSessions'
import { QUERY_STALE_LONG_MS } from '../../lib/constants'
import { formatLongDate } from '../../lib/dates'
import { EQUIPMENT_LABEL, muscleLabels } from '../../lib/exercises'
import { formatNumber } from '../../lib/numbers'
import { formatReps } from '../../lib/workoutPlans'
import { SET_KIND_LABEL, STATUS_LABEL, lastKey, type Session } from '../../lib/workoutSession'
import type { CoachProgram } from '../../lib/coachProgram'
import { ActiveWorkout } from '../gym-mode/ActiveWorkout'
import { WorkoutSummary } from '../gym-mode/WorkoutSummary'

/** /palestra/allenamento/:id — l'allenamento in corso (ActiveWorkout) o, se finito, il riepilogo. */
export function SessionScreen() {
  const { id } = useParams()
  const editor = useSessionEditor(id)
  const exercises = useExercises()
  const programs = useCoachPrograms()
  const navigate = useNavigate()
  const session = editor.session
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  // "Ultima volta": una richiesta per tutta la sessione (sessioni già terminate dello stesso esercizio).
  const refs = session?.exercises.map((exercise) => ({ catalogId: exercise.catalogId, userExerciseId: exercise.userExerciseId })) ?? []
  const lastTimes = useQuery({
    queryKey: ['workout_sessions', 'last', id, refs.map(lastKey).join('|')],
    queryFn: () => fetchLastTimes(refs),
    enabled: session !== undefined,
    staleTime: QUERY_STALE_LONG_MS,
  })

  if (editor.isPending) return <><ScreenHeader title="Allenamento" backTo="/palestra" /><div className="px-5 pt-4"><ListSkeleton rows={3} /></div></>
  if (editor.isError) return <><ScreenHeader title="Allenamento" backTo="/palestra" /><div className="px-5 pt-4"><ErrorState message={errorMessage(editor.error)} onRetry={editor.refetch} /></div></>
  if (!session) {
    return <><ScreenHeader title="Allenamento" backTo="/palestra" /><div className="px-5 pt-4"><FormMessage kind="error">Questo allenamento non esiste più.</FormMessage></div></>
  }

  const title = session.dayName ?? 'Allenamento libero'
  const program = session.planKey ? (programs.data?.find((item) => item.id === session.planKey)?.program ?? null) : null
  if (session.endedAt !== null) return <FinishedSession session={session} title={title} program={program} />

  return (
    <>
      <ScreenHeader title={title} backTo="/palestra" />
      <div className="space-y-3 px-5 pt-2">
        <p className="text-[13px] text-muted">
          {session.planName ? `${session.planName} · ` : ''}
          {formatLongDate(session.date)}
        </p>
        <ActiveWorkout session={session} editor={editor} lastTimes={lastTimes.data} library={exercises.data ?? []} program={program} />
        <NoteField key={session.note} saved={session.note} onSave={editor.setSessionNote} />
        <button
          type="button"
          onClick={() => {
            if (!confirmDiscard) return setConfirmDiscard(true)
            void editor.discard().then(() => navigate('/palestra', { replace: true }))
          }}
          className={dangerButtonClass}
        >
          {confirmDiscard ? 'Tocca ancora: si perde tutto l’allenamento' : 'Elimina questo allenamento'}
        </button>
      </div>
    </>
  )
}

function NoteField({ saved, onSave }: { saved: string; onSave: (note: string) => void }) {
  const [note, setNote] = useState(saved)
  return (
    <div>
      <label htmlFor="session-note" className="block text-[13px] font-semibold text-ink-2">
        Nota dell’allenamento
      </label>
      <textarea id="session-note" rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => note !== saved && onSave(note)} className={`${inputClass} py-3`} />
    </div>
  )
}

/** Allenamento terminato: riepilogo e serie in sola lettura (modificare un allenamento finito non è previsto in questa fase). */
function FinishedSession({ session, title, program }: { session: Session; title: string; program: CoachProgram | null }) {
  return (
    <>
      <ScreenHeader title={title} backTo="/palestra/allenamenti" />
      <div className="space-y-3 px-5 pt-2">
        <p className="text-[13px] text-muted">
          {session.planName ? `${session.planName} · ` : ''}
          {formatLongDate(session.date)}
        </p>
        <WorkoutSummary session={session} program={program} />
        <ul className="space-y-3">
          {session.exercises.map((exercise) => (
            <li key={exercise.id} className={`${cardClass} p-4 ${exercise.status === 'skipped' ? 'border-2 border-dashed border-ink' : ''}`}>
              <h3 className="text-[16px] font-extrabold">
                {exercise.name} <span className="text-[13px] font-semibold text-muted">· {STATUS_LABEL[exercise.status]}</span>
              </h3>
              <p className="text-[13px] text-muted">
                {muscleLabels(exercise.primaryMuscles)} · {EQUIPMENT_LABEL[exercise.equipment]}
                {exercise.plannedSets !== null && exercise.plannedRepsMin !== null ? ` · previsto ${exercise.plannedSets}×${formatReps(exercise.plannedRepsMin, exercise.plannedRepsMax)}` : ''}
              </p>
              {exercise.status !== 'skipped' && (
                <ul className="mt-2 space-y-1 text-[14px]">
                  {exercise.sets.map((set) => (
                    <li key={set.id} className={set.done ? 'font-semibold' : 'text-muted line-through'}>
                      {set.number}. {set.weightKg === null ? '–' : `${formatNumber(set.weightKg, 1)} kg`} × {set.reps ?? '–'}
                      {set.kind !== 'normal' ? ` · ${SET_KIND_LABEL[set.kind]}` : ''}
                      {set.done ? '' : ' (non fatta)'}
                    </li>
                  ))}
                </ul>
              )}
              {exercise.note && <p className="mt-1 text-[13px] text-ink-2">Nota: {exercise.note}</p>}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
