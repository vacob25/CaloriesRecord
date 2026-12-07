import { restClock, type RestState } from '../../lib/workoutFlow'
import { formatClock } from '../../lib/workoutSession'
import { numberClass } from './ui'
import { useRestCue } from './useCues'

interface Props {
  state: RestState
  now: string
  extraSeconds: number
  extendSeconds: number
  nextName: string | null
  onExtend: () => void
  onSkip: () => void
}

/**
 * Recupero: il conto parte dall'orario dell'ultima serie spuntata, quindi regge a telefono bloccato o app in secondo piano.
 * A metà superserie non c'è recupero ("subito l'altro esercizio"). Il segnale di fine è un bip (e una vibrazione se il telefono la ha).
 */
export function RestBar({ state, now, extraSeconds, extendSeconds, nextName, onExtend, onSkip }: Props) {
  const clock = restClock(state, now, extraSeconds)
  useRestCue(clock.done, state.since)

  if (state.nextImmediately) {
    return (
      <div role="status" className="rounded-button border border-line bg-raised p-3 text-[15px] font-bold">
        Subito {nextName ?? 'l’altro esercizio'}: niente recupero
      </div>
    )
  }
  const fraction = clock.remaining === null || state.targetSeconds === null ? 0 : Math.min(1, clock.elapsed / (state.targetSeconds + extraSeconds))
  return (
    <div className={`rounded-button border p-3 ${clock.done ? 'border-green bg-green-tint' : 'border-line bg-raised'}`} role="timer" aria-label="Recupero">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold text-muted">{clock.done ? 'Recupero finito' : clock.remaining === null ? 'Recupero' : 'Recupero, mancano'}</p>
          <p className={`${numberClass} text-[34px] leading-none`}>{formatClock(clock.remaining === null ? clock.elapsed : clock.done ? clock.elapsed - (state.targetSeconds ?? 0) - extraSeconds : clock.remaining)}</p>
          {clock.done && <p className="text-[12px] text-ink-2">oltre il previsto</p>}
        </div>
        <div className="flex gap-2">
          {state.targetSeconds !== null && (
            <button type="button" onClick={onExtend} className="min-h-11 rounded-button border border-line px-3 text-[14px] font-bold">
              +{extendSeconds} s
            </button>
          )}
          <button type="button" onClick={onSkip} className="min-h-11 rounded-button border border-line px-3 text-[14px] font-bold">
            Salta
          </button>
        </div>
      </div>
      {state.targetSeconds !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full bg-green" style={{ width: `${fraction * 100}%` }} /></div>}
    </div>
  )
}
