import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'

import { QUERY_STALE_LONG_MS } from '../lib/constants'
import {
  addSet,
  appendExercise,
  finishSession,
  pauseSession,
  resumeSession,
  removeExercise,
  removeSet,
  setExerciseNote,
  setStatus,
  toggleSetDone,
  touchActivity,
  updateSet,
  type ExerciseStatus,
  type LastTime,
  type Session,
  type SessionExercise,
  type SetKind,
} from '../lib/workoutSession'
import { moveExercise, substituteExercise, type Replacement } from '../lib/workoutFlow'
import { newId } from './ids'
import { errorMessage } from './dbErrors'
import {
  deleteSessionExerciseRow,
  deleteSessionRow,
  deleteSetRow,
  getSession,
  insertSessionExercise,
  saveExerciseFields,
  saveExerciseRows,
  saveSessionFields,
  saveSets,
} from './workoutSessions'

export const sessionKey = (id: string) => ['workout_sessions', 'detail', id] as const

/**
 * Una sessione in corso (o finita) e tutte le sue modifiche. Il telefono è la fonte: ogni tocco cambia subito la schermata
 * (funzioni pure di `lib/workoutSession`) e poi si salva sul database in ordine, una richiesta alla volta, così due modifiche
 * veloci alla stessa serie arrivano nell'ordine giusto. Se un salvataggio fallisce, `saveError` lo dice e la sessione si
 * riallinea con il server. (Senza rete la bozza locale arriva con la Fase 5b.)
 */
export function useSessionEditor(id: string | undefined) {
  const client = useQueryClient()
  const query = useQuery({ queryKey: sessionKey(id ?? ''), queryFn: () => getSession(id ?? ''), enabled: Boolean(id), staleTime: QUERY_STALE_LONG_MS })
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const [pending, setPending] = useState(0)
  const [saveError, setSaveError] = useState<string | null>(null)

  const edit = useCallback(
    (change: (session: Session) => Session, persist: (next: Session, previous: Session) => Promise<void>) => {
      if (!id) return
      const previous = client.getQueryData<Session | null>(sessionKey(id))
      if (!previous) return
      const changed = change(previous)
      if (changed === previous) return
      // Ogni modifica è attività: `lastActivityAt` avanza (anche sul server, per un trigger della migrazione 021).
      const next = touchActivity(changed, new Date().toISOString())
      client.setQueryData(sessionKey(id), next)
      setSaveError(null)
      setPending((count) => count + 1)
      chain.current = chain.current
        .then(() => persist(next, previous))
        .catch((error: unknown) => {
          setSaveError(errorMessage(error))
          // Si riparte da ciò che c'è davvero sul server.
          return client.invalidateQueries({ queryKey: sessionKey(id) })
        })
        .finally(() => setPending((count) => count - 1))
    },
    [client, id],
  )

  const exerciseOf = (session: Session, exerciseId: string): SessionExercise => session.exercises.find((exercise) => exercise.id === exerciseId)!

  return {
    session: query.data ?? undefined,
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: () => void query.refetch(),
    /** Salvataggi ancora in corso. */
    pending,
    saveError,
    clearSaveError: () => setSaveError(null),

    setValues: (setId: string, patch: { weightKg?: number | null; reps?: number | null; kind?: SetKind; rir?: number | null; note?: string; pain?: boolean }, exerciseId: string) =>
      edit((session) => updateSet(session, setId, patch), (next) => saveSets(exerciseId, exerciseOf(next, exerciseId).sets.filter((set) => set.id === setId))),

    toggleDone: (setId: string, exerciseId: string) =>
      edit(
        (session) => toggleSetDone(session, setId, new Date().toISOString()),
        async (next, previous) => {
          const exercise = exerciseOf(next, exerciseId)
          await saveSets(exerciseId, exercise.sets.filter((set) => set.id === setId))
          if (exercise.status !== exerciseOf(previous, exerciseId).status) await saveExerciseFields(exerciseId, { status: exercise.status })
        },
      ),

    addSet: (exerciseId: string) =>
      edit((session) => addSet(session, exerciseId, newId), (next, previous) => {
        const before = new Set(exerciseOf(previous, exerciseId).sets.map((set) => set.id))
        return saveSets(exerciseId, exerciseOf(next, exerciseId).sets.filter((set) => !before.has(set.id)))
      }),

    removeSet: (setId: string, exerciseId: string) =>
      edit(
        (session) => removeSet(session, setId),
        async (next) => {
          await deleteSetRow(setId)
          // Le serie rimaste cambiano numero.
          await saveSets(exerciseId, exerciseOf(next, exerciseId).sets)
        },
      ),

    setStatus: (exerciseId: string, status: ExerciseStatus) => edit((session) => setStatus(session, exerciseId, status), () => saveExerciseFields(exerciseId, { status })),

    setNote: (exerciseId: string, note: string) => edit((session) => setExerciseNote(session, exerciseId, note), () => saveExerciseFields(exerciseId, { note })),

    addExercise: (exercise: SessionExercise) =>
      edit((session) => appendExercise(session, exercise), (next) => insertSessionExercise(next.id, next.exercises[next.exercises.length - 1]!)),

    removeExercise: (exerciseId: string) => edit((session) => removeExercise(session, exerciseId), () => deleteSessionExerciseRow(exerciseId)),

    setSessionNote: (note: string) => edit((session) => ({ ...session, note }), (next) => saveSessionFields(next.id, { note })),

    pause: () => edit((session) => pauseSession(session, new Date().toISOString()), (next) => saveSessionFields(next.id, { status: next.status, pauses: next.pauses })),

    resume: () => edit((session) => resumeSession(session, new Date().toISOString()), (next) => saveSessionFields(next.id, { status: next.status, pauses: next.pauses })),

    /** Sposta un esercizio su (−1) o giù (+1). */
    move: (exerciseId: string, direction: -1 | 1) => edit((session) => moveExercise(session, exerciseId, direction), (next) => saveExerciseRows(next.id, next.exercises)),

    /** Attrezzo occupato: l'esercizio diventa un altro ma resta quello del piano; la sostituzione si ricorda nella nota. */
    substitute: (exerciseId: string, replacement: Replacement, last: LastTime | undefined) =>
      edit(
        (session) => substituteExercise(session, exerciseId, replacement, last),
        async (next) => {
          await saveExerciseRows(next.id, [exerciseOf(next, exerciseId)])
          await saveSets(exerciseId, exerciseOf(next, exerciseId).sets)
        },
      ),

    finish: () => edit((session) => finishSession(session, new Date().toISOString()), (next) => saveSessionFields(next.id, { endedAt: next.endedAt, status: next.status, pauses: next.pauses })),

    /** Elimina la sessione intera (si perde tutto). */
    discard: async () => {
      if (!id) return
      await chain.current
      await deleteSessionRow(id)
      client.removeQueries({ queryKey: sessionKey(id) })
      await client.invalidateQueries({ queryKey: ['workout_sessions'] })
    },
  }
}
