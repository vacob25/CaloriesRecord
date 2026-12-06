import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { FormMessage } from '../../components/States'
import { cardClass, secondaryButtonClass } from '../../components/ui'
import { startCoachSession } from '../../data/coachWorkout'
import { errorMessage } from '../../data/dbErrors'
import { queryKeys } from '../../data/queries'
import { blockProgress, defaultWeekNumber, nextWorkout, weekOn, type CoachProgram } from '../../lib/coachProgram'
import { formatLongDate } from '../../lib/dates'
import type { Exercise } from '../../lib/exercises'
import { Segmented } from '../coach/coachUi'

interface Props {
  program: CoachProgram
  today: string
  exercises: readonly Exercise[]
  initialWeek?: number
  initialSessionId?: string
  onBack: () => void
}

/** Inizia un allenamento dalla scheda del coach: scegli la settimana (di oggi di default) e la seduta; esercizi, serie e recuperi si precompilano. */
export function CoachStart({ program, today, exercises, initialWeek, initialSessionId, onBack }: Props) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const [week, setWeek] = useState(() => (initialWeek && program.weeks.some((item) => item.number === initialWeek) ? initialWeek : defaultWeekNumber(program, today)))
  const currentWeek = weekOn(program, today)?.number ?? null
  const progress = blockProgress(program, today)
  const suggested = initialSessionId && program.sessions.some((item) => item.id === initialSessionId) ? initialSessionId : (nextWorkout(program, today)?.session.id ?? null)
  // Domanda rapida prima della seduta (es. "Hai giocato una partita ieri?"): le regole stanno nella scheda, non nell'app.
  const [asking, setAsking] = useState<string | null>(null)
  const rulesFor = (sessionId: string) => program.matchRules.filter((rule) => rule.sessionId === sessionId)
  const askingRules = asking ? rulesFor(asking) : []
  const deload = program.weeks.find((item) => item.number === week)?.deload ?? false

  const start = useMutation({
    mutationFn: ({ sessionId, matchRuleId }: { sessionId: string; matchRuleId: string | null }) => {
      const session = program.sessions.find((item) => item.id === sessionId)
      if (!session) throw new Error('Seduta non trovata.')
      return startCoachSession({ program, session, week, today, exercises, matchRuleId })
    },
    onSuccess: (id) => navigate(`/palestra/allenamento/${id}`, { replace: true }),
    // Gli esercizi nuovi della scheda sono entrati nell'elenco personale, anche se poi il salvataggio è fallito.
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.userExercises }),
  })

  return (
    <>
      <p className="text-[15px] text-ink-2">
        {program.title}: scegli la settimana e la seduta. Serie, ripetizioni e recuperi sono quelli di quella settimana.
      </p>
      {progress.status === 'before' && <p className="text-[13px] text-muted">Il blocco inizia il {formatLongDate(program.startDate)}: puoi comunque provare una settimana a scelta.</p>}
      {progress.status === 'after' && <p className="text-[13px] text-muted">Il blocco è finito il {formatLongDate(program.endDate)}: puoi comunque ripetere una settimana a scelta.</p>}
      <Segmented
        label="Settimana"
        options={program.weeks.map((item) => ({ value: item.number, label: `S${item.number}`, hint: item.number === currentWeek ? 'questa settimana' : undefined }))}
        value={week}
        highlight={currentWeek ?? undefined}
        onChange={setWeek}
      />
      {deload && <p className="text-[13px] font-semibold text-ink-2">Settimana di scarico: meno serie, stesso carico di lavoro leggero.</p>}
      <ul className="space-y-2">
        {program.sessions.map((session) => (
          <li key={session.id}>
            <button
              type="button"
              disabled={start.isPending}
              onClick={() => (rulesFor(session.id).length > 0 ? setAsking(session.id) : start.mutate({ sessionId: session.id, matchRuleId: null }))}
              className={`${cardClass} flex min-h-16 w-full items-center justify-between px-4 py-3 text-left disabled:opacity-60 ${suggested === session.id ? 'border-2 border-green' : ''}`}
            >
              <span>
                <span className="block text-[17px] font-extrabold">
                  {session.dayLabel} · {session.title}
                </span>
                <span className="block text-[13px] text-muted">
                  {session.exercises.length} esercizi · {session.duration}
                </span>
              </span>
              {suggested === session.id && <span className="rounded-full bg-green px-2 py-0.5 text-[12px] font-bold text-surface">Consigliato</span>}
            </button>
          </li>
        ))}
      </ul>
      {asking && askingRules.length > 0 && (
        <div role="dialog" aria-label="Prima di iniziare" className={`${cardClass} space-y-3 p-4`}>
          <h2 className="text-[17px] font-extrabold">{askingRules[0]!.question}</h2>
          <div className="grid gap-2">
            {askingRules.map((rule) => (
              <button key={rule.id} type="button" disabled={start.isPending} onClick={() => start.mutate({ sessionId: asking, matchRuleId: rule.id })} className={secondaryButtonClass}>
                {rule.hardLabel}
              </button>
            ))}
            <button type="button" disabled={start.isPending} onClick={() => start.mutate({ sessionId: asking, matchRuleId: null })} className={secondaryButtonClass}>
              No, seduta normale
            </button>
            <button type="button" onClick={() => setAsking(null)} className="min-h-11 text-[14px] font-bold text-ink-2 underline">
              Annulla
            </button>
          </div>
        </div>
      )}
      <button type="button" onClick={onBack} className={secondaryButtonClass}>
        Indietro
      </button>
      {start.isPending && (
        <p role="status" className="text-[13px] text-muted">
          Preparo l’allenamento…
        </p>
      )}
      {start.isError && <FormMessage kind="error">{errorMessage(start.error)}</FormMessage>}
    </>
  )
}
