import { Link } from 'react-router-dom'

import { formatLongDate, formatShortDate, addDays } from '../../lib/dates'
import { blockProgress, isoWeekday, nextWorkout, weekOn, type CoachProgram } from '../../lib/coachProgram'
import { Callout, Card, Chip, Eyebrow, Lead } from './coachUi'

interface Props {
  program: CoachProgram
  /** Id della riga salvata (serve a iniziare l'allenamento da questa scheda). */
  storedId: string
  today: string
  onOpenSession: (sessionId: string, week: number) => void
}

/** Tab Panoramica: intestazione e obiettivi (pagina 1), avanzamento del blocco, prossimo allenamento. */
export function CoachOverview({ program, storedId, today, onOpenSession }: Props) {
  const progress = blockProgress(program, today)
  const week = weekOn(program, today)
  const next = nextWorkout(program, today)
  const todayWeekday = isoWeekday(today)
  const percent = Math.round(progress.fraction * 100)
  const facts: [string, string][] = [
    ['Obiettivo del blocco', program.goalBlock],
    ['Obiettivo del percorso', program.goalPath],
    ['Livello', program.level],
    ['Frequenza', program.frequency],
    ['Durata seduta', program.sessionDuration],
    ['Split', program.split],
  ]

  return (
    <div className="space-y-3">
      <Card>
        <Eyebrow>{program.kicker}</Eyebrow>
        <p className="mt-1 text-[22px] leading-tight font-extrabold">{program.title}</p>
        <p className="mt-1 text-[14px] text-ink-2">
          {program.athlete} · {formatShortDate(program.startDate)} → {formatShortDate(program.endDate)} · {program.weeksCount} settimane
        </p>
        <div className="mt-4">
          <p className="text-[14px] font-semibold">
            {progress.status === 'before' && `Inizia ${formatLongDate(program.startDate)}`}
            {progress.status === 'running' && `Settimana ${week?.number ?? '—'} di ${program.weeksCount}${week?.deload ? ' · scarico' : ''} · giorno ${progress.dayNumber} di ${progress.totalDays}`}
            {progress.status === 'after' && 'Blocco concluso'}
          </p>
          <div
            role="progressbar"
            aria-label="Avanzamento del blocco"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-2 h-2.5 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full rounded-full bg-green" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </Card>

      <Card title="Prossimo allenamento" id="next-title">
        {next ? (
          <>
            <p className="text-[15px]">
              <span className="font-bold first-letter:uppercase">{relativeDay(next.date, today)}</span> · S{next.week.number}
            </p>
            <p className="mt-1 text-[18px] font-extrabold">
              {next.session.dayLabel} · {next.session.title} <span className="text-[14px] font-semibold text-muted">{next.session.duration}</span>
            </p>
            <button
              type="button"
              onClick={() => onOpenSession(next.session.id, next.week.number)}
              className="mt-3 min-h-11 w-full rounded-button bg-green px-4 text-[15px] font-bold text-surface"
            >
              Apri la seduta
            </button>
            <Link
              to={`/palestra/allenamento/nuovo?scheda=${encodeURIComponent(storedId)}&sett=${next.week.number}&seduta=${next.session.id}`}
              className="mt-2 flex min-h-11 w-full items-center justify-center rounded-button border border-green px-4 text-[15px] font-bold text-green-dark"
            >
              Avvia questa seduta
            </Link>
          </>
        ) : (
          <p className="text-[15px] text-ink-2">Nessuna seduta: il blocco è finito.</p>
        )}
      </Card>

      <dl className="grid grid-cols-2 gap-2">
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-card bg-surface p-3 shadow-[0_1px_3px_rgba(21,23,30,0.08)]">
            <dt>
              <Eyebrow>{label}</Eyebrow>
            </dt>
            <dd className="mt-1 text-[14px]">{value}</dd>
          </div>
        ))}
      </dl>

      <Card title="La settimana" id="schedule-title">
        <ul className="grid grid-cols-4 gap-1.5">
          {program.weekSchedule.map((item, index) => (
            <li
              key={item.day}
              aria-current={index + 1 === todayWeekday ? 'date' : undefined}
              className={`rounded-button p-2 ${item.gym ? 'bg-green-tint' : 'bg-bg'} ${index + 1 === todayWeekday ? 'ring-2 ring-ink' : ''}`}
            >
              <span className="block text-[12px] font-extrabold">{item.day}</span>
              <span className="block text-[11px] font-bold text-green-dark uppercase">{item.tag}</span>
              <span className="block text-[12px] leading-tight font-semibold">{item.title}</span>
              {item.duration && <span className="block text-[11px] text-muted">{item.duration}</span>}
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Serie dirette a settimana" id="targets-title">
        <ul className="flex flex-wrap gap-1.5">
          {program.weeklyTargets.map((target) => (
            <li key={target.muscle}>
              <Chip>
                {target.label} <strong className="ml-1 font-extrabold text-green-dark">{target.sets}</strong>
              </Chip>
            </li>
          ))}
        </ul>
      </Card>

      {program.generalNotes.map((note) => (
        <Callout key={note.title}>
          <Lead title={note.title} text={note.text} />
        </Callout>
      ))}
    </div>
  )
}

function relativeDay(date: string, today: string): string {
  if (date === today) return 'oggi'
  if (date === addDays(today, 1)) return 'domani'
  return formatLongDate(date)
}
