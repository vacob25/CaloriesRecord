import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { dangerButtonClass, primaryButtonClass, secondaryButtonClass } from '../../components/ui'
import { useGymSettings } from '../../data/gymSettings'
import { fetchExerciseHistory } from '../../data/workoutSessions'
import { newId } from '../../data/ids'
import type { useSessionEditor } from '../../data/useSessionEditor'
import type { CoachProgram } from '../../lib/coachProgram'
import { matchExercise } from '../../lib/coachWorkout'
import { QUERY_STALE_LONG_MS } from '../../lib/constants'
import type { Exercise } from '../../lib/exercises'
import { kgSteps } from '../../lib/gymSettings'
import { formatNumber } from '../../lib/numbers'
import { suggestProgression, type HistorySession, type Suggestion } from '../../lib/progression'
import { carryForward, nextSlot, replacementFrom, restState, type Replacement } from '../../lib/workoutFlow'
import { detectRecords, e1rm, type RecordKind } from '../../lib/workoutStats'
import {
  formatClock,
  lastKey,
  newExerciseFor,
  sessionElapsedSeconds,
  summarizeSession,
  type LastTime,
  type Session,
  type SessionExercise,
  type SessionSet,
} from '../../lib/workoutSession'
import { guessEquipment } from '../../lib/coachWorkout'
import { ExercisePicker } from '../gym/ExercisePicker'
import { useNow } from '../gym/useNow'
import { useWakeLock } from '../gym/useWakeLock'
import { CurrentSetCard } from './CurrentSetCard'
import { planInfo } from './planInfo'
import { RestBar } from './RestBar'
import { numberClass } from './ui'

type Editor = ReturnType<typeof useSessionEditor>

interface Props {
  session: Session
  editor: Editor
  lastTimes: ReadonlyMap<string, LastTime> | undefined
  library: readonly Exercise[]
  program: CoachProgram | null
}

const RECORD_TEXT: Record<RecordKind, string> = { weight: 'Più peso di sempre', reps: 'Più ripetizioni a questo peso', e1rm: 'Massimale stimato più alto' }

/** Le serie dello storico come `SessionSet` (basta per i calcoli dei record). */
const asSets = (history: readonly HistorySession[]): SessionSet[] =>
  history.flatMap((item) => item.sets.map((set, index) => ({ id: `${item.date}-${index}`, number: index + 1, kind: set.kind, weightKg: set.weightKg, reps: set.reps, done: true, completedAt: item.date, rir: set.rir, note: '', pain: false })))

const readTicks = (id: string): number[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(`caloriesrecord.warmup.${id}`) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((value): value is number => typeof value === 'number') : []
  } catch {
    return []
  }
}

/** Allenamento in corso: riscaldamento, serie da fare con un tocco, recupero, superserie, sostituzioni, pausa. */
export function ActiveWorkout({ session, editor, lastTimes, library, program }: Props) {
  const paused = session.status === 'paused'
  const now = useNow(!paused)
  const wake = useWakeLock(true)
  const [focusSetId, setFocusSetId] = useState<string | null>(null)
  const [extra, setExtra] = useState<{ since: string; seconds: number } | null>(null)
  const [skippedRest, setSkippedRest] = useState<string | null>(null)
  const [picking, setPicking] = useState<'add' | { swap: string } | null>(null)
  const [swapping, setSwapping] = useState<string | null>(null)
  const [record, setRecord] = useState<{ kinds: RecordKind[]; name: string } | null>(null)
  const [finishing, setFinishing] = useState(false)
  const settings = useGymSettings()
  const [lastAdded, setLastAdded] = useState<string | null>(null)

  const slot = nextSlot(session)
  const focusId = focusSetId ?? slot?.setId ?? null
  let focus: { exercise: SessionExercise; set: SessionSet; index: number } | null = null
  for (const exercise of session.exercises) {
    const index = exercise.sets.findIndex((set) => set.id === focusId)
    if (index >= 0) focus = { exercise, set: exercise.sets[index]!, index }
  }

  // Storico dell'esercizio in primo piano (doppia progressione, record, miglior serie): una richiesta, in cache.
  const history = useQuery({
    queryKey: ['workout_sessions', 'history', session.id, focus ? lastKey(focus.exercise) : null],
    queryFn: () => fetchExerciseHistory(focus!.exercise, session.id),
    enabled: focus !== null && (focus.exercise.catalogId !== null || focus.exercise.userExerciseId !== null),
    staleTime: QUERY_STALE_LONG_MS,
  })
  const historySets = useMemo(() => asSets(history.data ?? []), [history.data])
  const best = useMemo(() => {
    let top: { weightKg: number; reps: number; value: number } | null = null
    for (const set of historySets) {
      const value = e1rm(set.weightKg, set.reps)
      if (set.kind !== 'warmup' && value !== null && (top === null || value > top.value)) top = { weightKg: set.weightKg!, reps: set.reps!, value }
    }
    return top
  }, [historySets])

  const rest = restState(session)
  const restExtra = rest && extra?.since === rest.since ? extra.seconds : 0
  const showRest = rest !== null && slot !== null && skippedRest !== rest.since && !paused
  const nameOf = (id: string | undefined) => session.exercises.find((exercise) => exercise.id === id)?.name ?? null

  const done = (set: SessionSet, exercise: SessionExercise) => {
    const wasDone = set.done
    editor.toggleDone(set.id, exercise.id)
    setFocusSetId(null)
    if (wasDone) return
    const carry = carryForward(exercise.sets, set.id)
    if (carry) editor.setValues(carry.setId, carry.patch, exercise.id)
    // Record: confronto con lo storico e con le serie già fatte oggi nello stesso esercizio.
    const today = exercise.sets.filter((item) => item.done && item.id !== set.id)
    const kinds = detectRecords([...historySets, ...today], { ...set, done: true })
    setRecord(kinds.length > 0 ? { kinds, name: exercise.name } : null)
  }

  const undoLast = () => {
    let latest: { set: SessionSet; exercise: SessionExercise } | null = null
    for (const exercise of session.exercises) for (const set of exercise.sets) if (set.done && set.completedAt && (!latest || set.completedAt >= latest.set.completedAt!)) latest = { set, exercise }
    if (latest) {
      editor.toggleDone(latest.set.id, latest.exercise.id)
      setFocusSetId(latest.set.id)
      setRecord(null)
    }
  }

  const substitute = (exercise: SessionExercise, replacement: Replacement) => {
    editor.substitute(exercise.id, replacement, undefined)
    setSwapping(null)
    setPicking(null)
  }
  const substituteByName = (exercise: SessionExercise, name: string) => {
    const known = matchExercise(name, library)
    substitute(exercise, known ? replacementFrom(known) : { name, equipment: guessEquipment(name), primaryMuscles: exercise.primaryMuscles, secondaryMuscles: exercise.secondaryMuscles, catalogId: null, userExerciseId: null })
  }

  const summary = summarizeSession(session, now)
  const info = focus ? planInfo(program, session, focus.exercise) : null
  const reasonLine = session.note.split('\n').find((line) => line.trim() !== '' && !line.startsWith('Riscaldamento:') && !line.startsWith('Defaticamento:'))
  const warmupLine = session.note.split('\n').find((line) => line.startsWith('Riscaldamento:'))?.slice('Riscaldamento:'.length).trim()

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold text-muted">Durata</p>
          <p className={`${numberClass} text-[34px] leading-none`}>{formatClock(sessionElapsedSeconds(session, now))}</p>
        </div>
        <button type="button" onClick={() => (paused ? editor.resume() : editor.pause())} className="min-h-12 rounded-button border border-line px-4 text-[15px] font-bold">
          {paused ? 'Riprendi' : 'Pausa'}
        </button>
      </div>

      {paused && (
        <div role="status" className="rounded-button border-l-4 border-amber bg-raised p-3 text-[15px] font-bold">
          In pausa: il tempo non conta. Tocca “Riprendi” quando riparti.
        </div>
      )}

      {reasonLine && (
        <p className="rounded-button border-l-4 border-amber bg-raised p-3 text-[14px] font-semibold">
          {reasonLine}
        </p>
      )}

      {warmupLine && <Warmup id={session.id} text={warmupLine} />}

      {showRest && rest && (
        <RestBar
          state={rest}
          now={now}
          extraSeconds={restExtra}
          nextName={nameOf(slot ? slot.exerciseId : undefined)}
          extendSeconds={settings.restExtendSeconds}
          onExtend={() => setExtra({ since: rest.since, seconds: restExtra + settings.restExtendSeconds })}
          onSkip={() => setSkippedRest(rest.since)}
        />
      )}

      {record && (
        <p role="status" className="gym-pop rounded-button border border-green bg-green-tint p-3 text-[16px] font-extrabold text-green-dark">
          🏆 Record · {record.name}: {record.kinds.map((kind) => RECORD_TEXT[kind]).join(' · ')}
        </p>
      )}

      {editor.saveError && (
        <div role="alert" className="rounded-button border-l-4 border-ink bg-surface p-3 text-[14px] font-semibold">
          <p>⚠︎ Non salvato: {editor.saveError}</p>
          <button type="button" onClick={editor.clearSaveError} className="mt-1 min-h-11 text-[14px] font-bold underline">
            Ho capito, riallineo con il server
          </button>
        </div>
      )}
      <p role="status" className="min-h-4 text-[12px] text-muted">
        {editor.pending > 0 ? 'Salvataggio…' : ''}
      </p>

      {focus ? (
        <CurrentSetCard
          key={focus.set.id}
          exercise={focus.exercise}
          set={focus.set}
          setIndex={focus.index}
          partnerName={nameOf(session.exercises.find((other) => other.id !== focus.exercise.id && other.supersetGroup !== null && other.supersetGroup === focus.exercise.supersetGroup)?.id)}
          info={info}
          last={lastTimes?.get(lastKey(focus.exercise))}
          best={best}
          onPatch={(patch) => editor.setValues(focus.set.id, patch, focus.exercise.id)}
          onDone={() => done(focus.set, focus.exercise)}
          onUndo={undoLast}
          canUndo={session.exercises.some((exercise) => exercise.sets.some((set) => set.done))}
        />
      ) : (
        <p className="rounded-card border border-line p-4 text-[16px] font-bold">Tutte le serie sono fatte. Puoi terminare o aggiungere un esercizio.</p>
      )}

      <ol className="space-y-2" aria-label="Esercizi">
        {session.exercises.map((exercise, index) => (
          <ExerciseRow
            key={exercise.id}
            exercise={exercise}
            isFirst={index === 0}
            isLast={index === session.exercises.length - 1}
            current={focus?.exercise.id === exercise.id}
            program={program}
            session={session}
            swapping={swapping === exercise.id}
            onFocus={() => setFocusSetId(exercise.sets.find((set) => !set.done)?.id ?? exercise.sets[0]?.id ?? null)}
            onMove={(direction) => editor.move(exercise.id, direction)}
            onSkip={() => editor.setStatus(exercise.id, exercise.status === 'skipped' ? 'todo' : 'skipped')}
            onRemove={() => editor.removeExercise(exercise.id)}
            onToggleSwap={() => setSwapping(swapping === exercise.id ? null : exercise.id)}
            onSwapName={(name) => substituteByName(exercise, name)}
            onSwapPick={() => setPicking({ swap: exercise.id })}
            onSetFocus={setFocusSetId}
          />
        ))}
      </ol>

      <button type="button" onClick={() => { setLastAdded(null); setPicking('add') }} className={secondaryButtonClass}>
        + Aggiungi un esercizio
      </button>

      {wake.supported && (
        <label className="flex min-h-11 items-center gap-3 text-[15px]">
          <input type="checkbox" checked={wake.enabled} onChange={(event) => wake.setEnabled(event.target.checked)} className="size-5 accent-green" />
          Tieni lo schermo acceso
        </label>
      )}

      {finishing ? (
        <div className="space-y-3 rounded-card border border-line p-4" role="region" aria-label="Termina allenamento">
          <h2 className="text-[17px] font-extrabold">Terminare l’allenamento?</h2>
          <p className="text-[15px]">
            {summary.exercisesDone} esercizi fatti, {summary.workSets} serie di lavoro, {summary.minutes} minuti.
          </p>
          {(summary.exercisesSkipped > 0 || summary.exercisesTodo > 0) && (
            <p className="rounded-button border-l-4 border-ink bg-bg p-3 text-[14px] font-semibold">
              {summary.exercisesSkipped > 0 && <>Saltati: {summary.skippedNames.join(', ')}. </>}
              {summary.exercisesTodo > 0 && <>Ancora da fare: {summary.exercisesTodo}. </>}
              Puoi terminare lo stesso: restano segnati.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setFinishing(false)} className={secondaryButtonClass}>
              Continua
            </button>
            <button type="button" disabled={editor.pending > 0} onClick={editor.finish} className={primaryButtonClass}>
              Termina
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setFinishing(true)} className={primaryButtonClass}>
          Termina allenamento
        </button>
      )}

      {picking && (
        <ExercisePicker
          exercises={library}
          usageOf={(exercise) => session.exercises.filter((item) => (exercise.catalogId ? item.catalogId === exercise.catalogId : item.userExerciseId === exercise.userExerciseId)).length}
          onAdd={(exercise) => {
            if (picking === 'add') {
              editor.addExercise(newExerciseFor(exercise, session.exercises.length, lastTimes?.get(lastKey({ catalogId: exercise.catalogId, userExerciseId: exercise.catalogId ? null : exercise.userExerciseId })), newId))
              setLastAdded(exercise.name)
            } else {
              const target = session.exercises.find((item) => item.id === picking.swap)
              if (target) substitute(target, replacementFrom(exercise))
            }
          }}
          onClose={() => setPicking(null)}
          lastAdded={picking === 'add' ? lastAdded : null}
        />
      )}
    </div>
  )
}

function Warmup({ id, text }: { id: string; text: string }) {
  const items = text.split(/\s*(?:;|\+|\n|·)\s*|\.\s+/).map((item) => item.trim().replace(/\.$/, '')).filter((item) => item !== '')
  const [ticked, setTicked] = useState<number[]>(() => readTicks(id))
  const toggle = (index: number) => {
    const next = ticked.includes(index) ? ticked.filter((value) => value !== index) : [...ticked, index]
    setTicked(next)
    try {
      localStorage.setItem(`caloriesrecord.warmup.${id}`, JSON.stringify(next))
    } catch {
      // Il promemoria resta solo su schermo.
    }
  }
  const complete = items.length > 0 && items.every((_, index) => ticked.includes(index))
  return (
    <details open={!complete} className="rounded-card border border-line p-3">
      <summary className="min-h-6 cursor-pointer text-[15px] font-bold">
        Riscaldamento {complete ? '✓' : `· ${ticked.length}/${items.length}`}
      </summary>
      <ul className="mt-2 space-y-1">
        {items.map((item, index) => (
          <li key={item}>
            <label className="flex min-h-11 items-center gap-3 text-[15px]">
              <input type="checkbox" checked={ticked.includes(index)} onChange={() => toggle(index)} className="size-5 accent-green" />
              {item}
            </label>
          </li>
        ))}
      </ul>
    </details>
  )
}

interface RowProps {
  exercise: SessionExercise
  isFirst: boolean
  isLast: boolean
  current: boolean
  program: CoachProgram | null
  session: Session
  swapping: boolean
  onFocus: () => void
  onMove: (direction: -1 | 1) => void
  onSkip: () => void
  onRemove: () => void
  onToggleSwap: () => void
  onSwapName: (name: string) => void
  onSwapPick: () => void
  onSetFocus: (setId: string) => void
}

/** Testo del chip di una serie fatta: "40×8" (lo stesso nel nome per VoiceOver, WCAG 2.5.3). */
const chipText = (set: SessionSet) => `${set.weightKg === null ? '–' : formatNumber(set.weightKg, 1)}×${set.reps ?? '–'}`

function ExerciseRow({ exercise, isFirst, isLast, current, program, session, swapping, onFocus, onMove, onSkip, onRemove, onToggleSwap, onSwapName, onSwapPick, onSetFocus }: RowProps) {
  const [menu, setMenu] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const settings = useGymSettings()
  const info = planInfo(program, session, exercise)
  const doneSets = exercise.sets.filter((set) => set.done && set.kind !== 'warmup')
  const finished = exercise.status !== 'skipped' && exercise.sets.length > 0 && exercise.sets.every((set) => set.done)
  const history = useQuery({
    queryKey: ['workout_sessions', 'history', session.id, lastKey(exercise)],
    queryFn: () => fetchExerciseHistory(exercise, session.id),
    enabled: finished && (exercise.catalogId !== null || exercise.userExerciseId !== null),
    staleTime: QUERY_STALE_LONG_MS,
  })
  const suggestion: Suggestion | null =
    finished && exercise.plannedRepsMin !== null
      ? suggestProgression({
          equipment: exercise.equipment,
          steps: kgSteps(settings),
          planned: { sets: exercise.plannedSets ?? exercise.sets.length, repsMin: exercise.plannedRepsMin, repsMax: exercise.plannedRepsMax, rirMin: info?.rirMin ?? null },
          current: exercise.sets.map((set) => ({ kind: set.kind, weightKg: set.weightKg, reps: set.reps, rir: set.rir, done: set.done })),
          previous: history.data ?? [],
        })
      : null

  return (
    <li className={`rounded-card border p-3 ${current ? 'border-green' : 'border-line'} ${exercise.status === 'skipped' ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onFocus} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="block truncate text-[16px] font-extrabold">
            {exercise.supersetGroup && <span className="mr-1 rounded bg-raised px-1.5 text-[12px] text-green-dark">{exercise.supersetGroup}</span>}
            {exercise.name}
            {exercise.status === 'skipped' && ' (saltato)'}
          </span>
          <span className="block text-[12px] text-muted">
            {doneSets.length}/{exercise.sets.length} serie
          </span>
        </button>
        <div className="flex gap-1" role="group" aria-label={`Sposta ${exercise.name}`}>
          <button type="button" disabled={isFirst} aria-label="Sposta su" onClick={() => onMove(-1)} className="size-11 rounded-button border border-line text-[16px] disabled:opacity-30">
            ↑
          </button>
          <button type="button" disabled={isLast} aria-label="Sposta giù" onClick={() => onMove(1)} className="size-11 rounded-button border border-line text-[16px] disabled:opacity-30">
            ↓
          </button>
          <button type="button" aria-expanded={menu} aria-label={`Altro su ${exercise.name}`} onClick={() => setMenu((value) => !value)} className="size-11 rounded-button border border-line text-[18px] font-extrabold">
            ⋯
          </button>
        </div>
      </div>
      <ul className="mt-1 flex flex-wrap gap-1" aria-label="Serie">
        {exercise.sets.map((set) => (
          <li key={set.id}>
            <button
              type="button"
              onClick={() => onSetFocus(set.id)}
              aria-label={set.done ? `Serie ${set.number} fatta: ${chipText(set)}${set.pain ? ', dolore' : ''}` : `Serie ${set.number}`}
              className={`min-h-11 min-w-11 rounded-full border px-2.5 text-[13px] font-bold ${set.done ? 'border-green bg-green-tint text-green-dark' : 'border-line text-muted'}`}
            >
              {set.done ? `${chipText(set)}${set.pain ? ' ⚠︎' : ''}` : set.number}
            </button>
          </li>
        ))}
      </ul>
      {suggestion && (
        <p role="status" className="mt-2 rounded-button bg-raised p-2 text-[14px] font-semibold">
          {suggestion.kind === 'increase' && `Prossima volta: ${formatNumber(suggestion.weightKg, 1)} kg, riparti da ${suggestion.restartReps} rip.`}
          {suggestion.kind === 'hold' && suggestion.reason}
          {suggestion.kind === 'reduce' && 'Ripetizioni in calo da due sedute: la prossima volta togli una serie e aggiungi 1 di RIR.'}
        </p>
      )}
      {menu && (
        <div className="mt-2 grid gap-2">
          <button type="button" onClick={onToggleSwap} className="min-h-11 rounded-button border border-line px-3 text-left text-[14px] font-bold">
            Attrezzo occupato: sostituisci
          </button>
          <button type="button" onClick={onSkip} className="min-h-11 rounded-button border border-line px-3 text-left text-[14px] font-bold">
            {exercise.status === 'skipped' ? 'Rimetti in programma' : 'Salta l’esercizio'}
          </button>
          <button
            type="button"
            onClick={() => (confirmRemove ? onRemove() : setConfirmRemove(true))}
            className={`${dangerButtonClass} !min-h-11 text-left`}
          >
            {confirmRemove ? 'Tocca ancora per togliere' : 'Togli dall’allenamento'}
          </button>
        </div>
      )}
      {swapping && (
        <div className="mt-2 space-y-2 rounded-button border border-line p-3" role="group" aria-label="Sostituzione">
          <p className="text-[13px] font-semibold text-ink-2">{info && info.alternatives.length > 0 ? 'Alternative della scheda:' : 'Nessuna alternativa nella scheda.'}</p>
          {info?.alternatives.map((name) => (
            <button key={name} type="button" onClick={() => onSwapName(name)} className="min-h-11 w-full rounded-button bg-green px-3 text-[15px] font-extrabold text-surface">
              Usa {name}
            </button>
          ))}
          <button type="button" onClick={onSwapPick} className="min-h-11 w-full rounded-button border border-line px-3 text-[14px] font-bold">
            Scegli un altro esercizio
          </button>
        </div>
      )}
    </li>
  )
}
