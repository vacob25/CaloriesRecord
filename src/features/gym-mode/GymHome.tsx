import { DraftBanner } from './DraftBanner'
import { HomeBodyMap } from './HomeBodyMap'
import { Link } from 'react-router-dom'

import { ErrorState } from '../../components/States'
import { useToday } from '../../components/useToday'
import { errorMessage } from '../../data/dbErrors'
import { useActiveSession, useCoachPrograms, useRecentSessions } from '../../data/queries'
import { blockProgress, isoWeekday, nextWorkout, weekOn, type CoachProgram } from '../../lib/coachProgram'
import { addDays, formatLongDate, formatShortDate, weekRange } from '../../lib/dates'
import { Button, Card, Chip, numberClass, ProgressRing, Stat } from './ui'
import { prepareGymTransition } from './gymTransition'

const relativeDay = (date: string, today: string): string => (date === today ? 'Oggi' : date === addDays(today, 1) ? 'Domani' : formatLongDate(date))

/** Home della modalità Palestra: la seduta di oggi dal piano del coach, la settimana, qualche numero e gli accessi. */
export function GymHome() {
  const today = useToday()
  const programs = useCoachPrograms()
  const running = useActiveSession()
  const recent = useRecentSessions()
  const stored = (programs.data ?? []).find((item) => item.program !== null)
  const program = stored?.program ?? null

  const thisWeek = weekRange(today)
  const doneThisWeek = (recent.data ?? []).filter((item) => item.status === 'completed' && item.date >= thisWeek.start && item.date <= thisWeek.end).length
  const planned = program ? program.weekSchedule.filter((day) => day.gym).length || program.sessions.length : 0
  const last = (recent.data ?? []).find((item) => item.status === 'completed')

  return (
    <>
      <header className="flex items-center gap-2 px-5 pt-6">
        <h1 className="flex-1 text-[28px] font-extrabold leading-tight">Palestra</h1>
        <Link to="/palestra/impostazioni" aria-label="Impostazioni palestra" className="flex size-11 items-center justify-center rounded-full bg-surface text-ink-2">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
        </Link>
        <Link
          to="/"
          viewTransition
          aria-label="Esci dalla palestra e torna a Oggi"
          onClick={() => prepareGymTransition('exit', { x: window.innerWidth * 0.15, y: window.innerHeight - 36 })}
          className="-mr-2 flex size-11 items-center justify-center rounded-full bg-surface text-ink-2"
        >
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
      </header>
      <DraftBanner />

      <div className="gym-stagger space-y-3 px-5 pt-4">
        {programs.isError ? (
          <ErrorState message={errorMessage(programs.error)} onRetry={() => void programs.refetch()} />
        ) : programs.isPending ? (
          <div role="status" aria-label="Caricamento della scheda" className="h-40 animate-pulse rounded-card bg-surface" />
        ) : (
          <TodayCard program={program} storedId={stored?.id ?? null} today={today} runningId={running.data?.id ?? null} />
        )}

        {program && <WeekStrip program={program} today={today} />}

        <Card label="Statistiche rapide">
          <div className="flex items-center gap-4">
            <ProgressRing fraction={planned > 0 ? doneThisWeek / planned : 0} label={`Sedute questa settimana: ${doneThisWeek} su ${planned}`}>
              <span className={`${numberClass} text-[20px]`}>
                {doneThisWeek}/{planned || '–'}
              </span>
            </ProgressRing>
            <div className="grid flex-1 grid-cols-2 gap-3">
              <Stat value={`${doneThisWeek}`} label="Sedute questa settimana" />
              <Stat value={last ? formatShortDate(last.date) : '–'} label="Ultimo allenamento" />
            </div>
          </div>
        </Card>

        <HomeBodyMap program={program} today={today} />

        <ul className="grid grid-cols-2 gap-3" aria-label="Altro">
          <li>
            <Button to="/palestra/schede" variant="secondary">Le mie schede</Button>
          </li>
          <li>
            <Button to="/palestra/esercizi" variant="secondary">Esercizi</Button>
          </li>
        </ul>
        <Button to={running.data ? `/palestra/allenamento/${running.data.id}` : '/palestra/allenamento/nuovo'} variant="secondary">
          {running.data ? 'Riprendi allenamento' : 'Inizia allenamento'}
        </Button>
      </div>
    </>
  )
}

function TodayCard({ program, storedId, today, runningId }: { program: CoachProgram | null; storedId: string | null; today: string; runningId: string | null }) {
  if (!program || !storedId) {
    return (
      <Card label="Oggi">
        <p className="text-[17px] font-extrabold">Nessuna scheda del coach</p>
        <p className="mt-1 text-[14px] text-ink-2">Importa il file della scheda per vedere qui la seduta di oggi.</p>
        <div className="mt-3">
          <Button to="/palestra/scheda-coach">Importa la scheda</Button>
        </div>
      </Card>
    )
  }
  const next = nextWorkout(program, today)
  const progress = blockProgress(program, today)
  const week = weekOn(program, today)
  if (!next) {
    return (
      <Card label="Oggi">
        <p className="text-[17px] font-extrabold">Blocco concluso</p>
        <p className="mt-1 text-[14px] text-ink-2">{program.title} è finito {formatLongDate(program.endDate)}.</p>
      </Card>
    )
  }
  const start = `/palestra/allenamento/nuovo?scheda=${encodeURIComponent(storedId)}&sett=${next.week.number}&seduta=${next.session.id}`
  return (
    <Card label="Oggi">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="accent">{relativeDay(next.date, today)}</Chip>
        <Chip>
          S{next.week.number} di {program.weeksCount}
          {next.week.deload ? ' · scarico' : ''}
        </Chip>
        {progress.status === 'before' && <Chip>Il blocco inizia {formatLongDate(program.startDate)}</Chip>}
        {week === null && progress.status === 'running' && <Chip>Fuori settimana</Chip>}
      </div>
      <p className="mt-3 text-[24px] leading-tight font-extrabold">{next.session.title}</p>
      <p className="text-[14px] text-ink-2">
        {next.session.dayLabel} · {next.session.duration} · {next.session.exercises.length} esercizi
      </p>
      <div className="mt-4">
        {runningId ? <Button to={`/palestra/allenamento/${runningId}`}>Riprendi</Button> : <Button to={start}>Avvia</Button>}
      </div>
    </Card>
  )
}

/** Lun-Dom dal piano (palestra, calcio, partita, riposo): oggi evidenziato, il significato sta nel testo e non solo nel colore. */
function WeekStrip({ program, today }: { program: CoachProgram; today: string }) {
  const todayIndex = isoWeekday(today) - 1
  return (
    <section aria-label="La settimana" className="rounded-card border border-line bg-surface p-3">
      <ol className="grid grid-cols-7 gap-1.5">
        {program.weekSchedule.map((day, index) => (
          <li
            key={day.day}
            aria-current={index === todayIndex ? 'date' : undefined}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-button px-0 py-2 text-center ${index === todayIndex ? 'bg-green-tint ring-2 ring-green' : ''}`}
          >
            <span className="text-[11px] font-bold text-muted">{day.day}</span>
            <span className={`flex size-8 items-center justify-center rounded-full text-[11px] font-extrabold ${day.gym ? 'bg-green text-surface' : 'bg-raised text-ink-2'}`}>{day.gym ? '●' : '–'}</span>
            <span className="w-full text-center text-[10px] leading-tight font-semibold text-ink-2">{day.tag}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
