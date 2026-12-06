import { useMutation, useQueryClient } from '@tanstack/react-query'

import { errorMessage } from '../../data/dbErrors'
import { useDraftSessions } from '../../data/queries'
import { confirmDraftSession, deleteSessionRow } from '../../data/workoutSessions'
import { AUTO_CLOSE_AFTER_HOURS } from '../../lib/autoClose'
import { formatShortDate } from '../../lib/dates'
import { Link } from 'react-router-dom'

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })

/** Allenamenti chiusi in automatico: si confermano (contano nelle statistiche) o si eliminano. Finché non si confermano, restano fuori da statistiche e "ultima volta". */
export function DraftBanner() {
  const drafts = useDraftSessions()
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: ['workout_sessions'] })
  const confirm = useMutation({ mutationFn: confirmDraftSession, onSettled: refresh })
  const discard = useMutation({ mutationFn: deleteSessionRow, onSettled: refresh })
  const items = drafts.data ?? []
  if (items.length === 0) return null
  const error = confirm.error ?? discard.error
  return (
    <section aria-label="Allenamenti da confermare" className="mx-5 mt-4 space-y-3">
      {items.map((item) => (
        <div key={item.id} role="status" className="rounded-card border border-amber bg-raised p-4">
          <p className="text-[15px] font-extrabold">Allenamento chiuso in automatico</p>
          <p className="mt-1 text-[14px] text-ink-2">
            {item.dayName ?? 'Allenamento libero'} · {formatShortDate(item.date)}: dopo {AUTO_CLOSE_AFTER_HOURS} ore senza attività l’ho chiuso alle {item.endedAt ? timeOf(item.endedAt) : '–'} ({item.workSets} serie di lavoro). Non conta nelle statistiche finché non lo confermi.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={confirm.isPending} onClick={() => confirm.mutate(item.id)} className="min-h-12 rounded-button bg-green text-[15px] font-extrabold text-surface disabled:opacity-60">
              Conferma
            </button>
            <button type="button" disabled={discard.isPending} onClick={() => discard.mutate(item.id)} className="min-h-12 rounded-button border border-line text-[15px] font-bold disabled:opacity-60">
              Elimina
            </button>
          </div>
          <Link to={`/palestra/allenamento/${item.id}`} className="mt-2 block min-h-11 text-[14px] font-bold underline">
            Guarda le serie
          </Link>
        </div>
      ))}
      {error && <p role="alert" className="text-[14px] font-semibold">⚠︎ {errorMessage(error)}</p>}
    </section>
  )
}
