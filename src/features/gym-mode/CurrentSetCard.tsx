import { useState } from 'react'

import { EQUIPMENT_LABEL, muscleLabels } from '../../lib/exercises'
import { formatNumber } from '../../lib/numbers'
import { useGymSettings } from '../../data/gymSettings'
import { kgStepFor } from '../../lib/gymSettings'
import { formatRest, formatReps, parseWeight } from '../../lib/workoutPlans'
import { parseDoneReps, summarizeLast, type LastTime, type SessionExercise, type SessionSet } from '../../lib/workoutSession'
import { inputClass } from '../../components/ui'
import type { PlanInfo } from './planInfo'
import { TempoGuide } from './TempoGuide'
import { numberClass } from './ui'

type Patch = { weightKg?: number | null; reps?: number | null; rir?: number | null; note?: string; pain?: boolean }

interface Props {
  exercise: SessionExercise
  set: SessionSet
  /** Posizione della serie tra quelle dell'esercizio e, se è in superserie, il nome del compagno. */
  setIndex: number
  partnerName: string | null
  info: PlanInfo | null
  last: LastTime | undefined
  /** La miglior serie dello storico (allenamenti confermati) per questo esercizio. */
  best: { weightKg: number; reps: number } | null
  onPatch: (patch: Patch) => void
  onDone: () => void
  onUndo: () => void
  canUndo: boolean
}

const tiny = 'text-[12px] font-semibold text-ink-2'
const stepButton = 'flex size-14 shrink-0 items-center justify-center rounded-button border border-line bg-raised text-[28px] font-extrabold active:bg-green-tint'

/** Un valore con − e + grandi (un pollice) e, al centro, il numero modificabile a mano. */
function Stepper({ label, value, step, unit, onChange, parse, format }: { label: string; value: number | null; step: number; unit: string; onChange: (value: number | null) => void; parse: (text: string) => { ok: true; value: number | null } | { ok: false; message: string }; format: (value: number) => string }) {
  const [error, setError] = useState<string | null>(null)
  const nudge = (direction: 1 | -1) => onChange(Math.max(0, Math.round(((value ?? 0) + direction * step) * 100) / 100))
  return (
    <div>
      <p className={tiny}>{label}</p>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`${label}: meno ${formatNumber(step, 1)}`} onClick={() => nudge(-1)} className={stepButton}>
          −
        </button>
        <input
          key={value ?? 'vuoto'}
          aria-label={`${label} (${unit})`}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={value === null ? '' : format(value)}
          onBlur={(event) => {
            const result = parse(event.target.value)
            setError(result.ok ? null : result.message)
            if (result.ok && result.value !== value) onChange(result.value)
          }}
          className={`${inputClass} !mt-0 min-w-0 flex-1 px-1 text-center ${numberClass} text-[30px]`}
        />
        <button type="button" aria-label={`${label}: più ${formatNumber(step, 1)}`} onClick={() => nudge(1)} className={stepButton}>
          +
        </button>
      </div>
      {error && <p role="alert" className="text-[13px] font-semibold">⚠︎ {error}</p>}
    </div>
  )
}

/** La serie da fare adesso: valori di partenza dall'ultima volta, stepper per l'attrezzo, RIR reale, un tocco su "Fatto". */
export function CurrentSetCard({ exercise, set, setIndex, partnerName, info, last, best, onPatch, onDone, onUndo, canUndo }: Props) {
  const lastText = summarizeLast(last)
  const range = exercise.plannedRepsMin !== null ? formatReps(exercise.plannedRepsMin, exercise.plannedRepsMax) : null
  const [showNote, setShowNote] = useState(false)
  const settings = useGymSettings()
  const rirText = info ? (info.weekRir && info.weekRir !== info.rir ? `${info.weekRir}` : info.rir) : null

  return (
    <section aria-label="Serie da fare" className="space-y-3 rounded-card border border-green bg-surface p-4">
      <div>
        {exercise.supersetGroup && (
          <p className="text-[12px] font-extrabold uppercase tracking-wide text-green-dark">
            Superserie {exercise.supersetGroup}
            {partnerName ? ` · poi ${partnerName}` : ''}
          </p>
        )}
        <h2 className="text-[22px] font-extrabold leading-snug">{exercise.name}</h2>
        <p className="text-[13px] text-muted">
          {muscleLabels(exercise.primaryMuscles)} · {EQUIPMENT_LABEL[exercise.equipment]}
        </p>
        <p className="mt-1 text-[15px] font-bold">
          Serie {setIndex + 1} di {exercise.sets.length}
          {range ? ` · ${range} rip.` : ''}
          {rirText && rirText !== '—' ? ` · RIR ${rirText}` : ''}
          {exercise.plannedRestSeconds ? ` · rec. ${formatRest(exercise.plannedRestSeconds)}` : ''}
        </p>
        {(lastText || best) && (
          <p className="text-[13px] font-semibold text-green-dark">
            {lastText ? `Ultima volta: ${lastText}` : ''}
            {best ? `${lastText ? ' · ' : ''}Miglior serie: ${formatNumber(best.weightKg, 1)} kg × ${best.reps}` : ''}
          </p>
        )}
      </div>

      {info && info.tempo.trim() !== '' && <TempoGuide tempo={info.tempo} />}

      {(info?.why || info?.notes || exercise.note) && (
        <details className="rounded-button border border-line p-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold">Note e perché</summary>
          <div className="mt-2 space-y-2 text-[14px] text-ink-2">
            {info?.notes && <p>{info.notes}</p>}
            {info?.why && (
              <p>
                <span className="font-bold text-ink">Perché: </span>
                {info.why}
              </p>
            )}
            {exercise.note && <p className="whitespace-pre-line text-[13px] text-muted">{exercise.note}</p>}
          </div>
        </details>
      )}

      <div className="grid grid-cols-1 gap-3">
        <Stepper label="Peso" unit="kg" value={set.weightKg} step={kgStepFor(settings, exercise.equipment)} onChange={(weightKg) => onPatch({ weightKg })} parse={parseWeight} format={(value) => formatNumber(value, 1)} />
        <Stepper label="Ripetizioni" unit="rip." value={set.reps} step={1} onChange={(reps) => onPatch({ reps })} parse={parseDoneReps} format={(value) => String(value)} />
      </div>

      <div role="group" aria-label="RIR reale: ripetizioni che ti restavano">
        <p className={tiny}>RIR reale (rip. in riserva)</p>
        <div className="grid grid-cols-5 gap-2">
          {[0, 1, 2, 3, 4].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={set.rir === value}
              onClick={() => onPatch({ rir: set.rir === value ? null : value })}
              className={`min-h-12 rounded-button border text-[18px] font-extrabold ${set.rir === value ? 'border-green bg-green text-surface' : 'border-line bg-raised'}`}
            >
              {value === 4 ? '4+' : value}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={set.pain} onClick={() => onPatch({ pain: !set.pain })} className={`min-h-11 rounded-button border px-3 text-[14px] font-bold ${set.pain ? 'border-amber bg-amber/20' : 'border-line'}`}>
          {set.pain ? '⚠︎ Dolore segnato' : 'Segna dolore'}
        </button>
        <button type="button" onClick={() => setShowNote((value) => !value)} className="min-h-11 rounded-button border border-line px-3 text-[14px] font-bold">
          {set.note ? 'Nota ✓' : 'Nota'}
        </button>
        {canUndo && (
          <button type="button" onClick={onUndo} className="ml-auto min-h-11 rounded-button px-3 text-[14px] font-bold underline">
            Annulla l’ultima serie
          </button>
        )}
      </div>
      {showNote && (
        <textarea aria-label="Nota della serie" rows={2} maxLength={200} defaultValue={set.note} onBlur={(event) => event.target.value !== set.note && onPatch({ note: event.target.value })} className={`${inputClass} py-3`} />
      )}

      <button type="button" onClick={onDone} className="min-h-16 w-full rounded-button bg-green text-[22px] font-extrabold text-surface active:opacity-80">
        {set.done ? 'Serie fatta ✓ (tocca per togliere)' : 'Fatto'}
      </button>
    </section>
  )
}

