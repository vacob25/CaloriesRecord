import { Link } from 'react-router-dom'

import { useActiveSession } from '../../data/queries'
import { useNow } from '../gym/useNow'
import { formatClock, pausedSeconds } from '../../lib/workoutSession'
import { centerOf, prepareGymTransition } from './gymTransition'

/** Barra "Allenamento in corso · 42:10" nell'app principale: uscire dalla palestra non ferma l'allenamento, questa lo riapre. */
export function ActiveWorkoutBar() {
  const running = useActiveSession()
  const active = running.data ?? null
  const now = useNow(active !== null)
  if (!active) return null
  const seconds = Math.max(0, Math.floor((Date.parse(now) - Date.parse(active.startedAt)) / 1000) - pausedSeconds(active.pauses, now))
  return (
    <Link
      to={`/palestra/allenamento/${active.id}`}
      viewTransition
      onClick={(event) => prepareGymTransition('enter', centerOf(event.currentTarget))}
      className="fixed inset-x-3 bottom-[calc(var(--spacing-nav)+env(safe-area-inset-bottom)+8px)] z-10 mx-auto flex min-h-12 max-w-[456px] items-center justify-between rounded-button bg-ink px-4 text-surface shadow-lg"
    >
      <span className="text-[14px] font-bold">{active.status === 'paused' ? 'Allenamento in pausa' : 'Allenamento in corso'}{active.dayName ? ` · ${active.dayName}` : ''}</span>
      <span className="text-[16px] font-extrabold tabular-nums" aria-label={`Durata ${formatClock(seconds)}`}>
        {formatClock(seconds)}
      </span>
    </Link>
  )
}
