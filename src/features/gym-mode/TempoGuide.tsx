import { useEffect, useMemo, useState } from 'react'

import { parseTempo } from '../../lib/workoutFlow'
import { beep } from './useCues'
import { numberClass } from './ui'

/**
 * Guida del tempo (es. 3-1-X): ripete le fasi con un bip a ogni cambio e il nome della fase in grande. Solo se il tempo della
 * scheda si legge; altrimenti non compare. I tempi vengono dalla scheda, non dall'app.
 */
export function TempoGuide({ tempo }: { tempo: string }) {
  const phases = useMemo(() => parseTempo(tempo), [tempo])
  const [running, setRunning] = useState(false)
  const [state, setState] = useState<{ phase: number; left: number | null; rep: number }>({ phase: 0, left: null, rep: 1 })

  useEffect(() => {
    if (!running || !phases) return
    let phase = 0
    let rep = 1
    let left = phases[0]!.seconds
    const timer = window.setInterval(() => {
      // La fase "X" (esplosiva) dura un battito: poi si passa alla successiva.
      left = left === null ? 0 : left - 1
      if (left <= 0) {
        phase += 1
        if (phase >= phases.length) {
          phase = 0
          rep += 1
        }
        left = phases[phase]!.seconds
        beep(phase === 0 ? 880 : 660, 90)
      }
      setState({ phase, left, rep })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, phases])

  const toggle = () => {
    if (!running && phases) {
      setState({ phase: 0, left: phases[0]!.seconds, rep: 1 })
      beep(660, 90)
    }
    setRunning((value) => !value)
  }

  if (!phases) return null
  const current = phases[state.phase]!
  return (
    <div className="rounded-button border border-line p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-ink-2">Tempo {tempo}</p>
        <button type="button" onClick={toggle} aria-pressed={running} className="min-h-11 rounded-button border border-line px-3 text-[14px] font-bold">
          {running ? 'Ferma guida' : 'Guida del tempo'}
        </button>
      </div>
      {running && (
        <p role="status" aria-live="off" className="mt-2 flex items-baseline justify-between">
          <span className="text-[20px] font-extrabold">{current.label}</span>
          <span className={`${numberClass} text-[36px]`}>{current.seconds === null ? 'X' : state.left}</span>
          <span className="text-[13px] text-muted">rip. {state.rep}</span>
        </p>
      )}
    </div>
  )
}
