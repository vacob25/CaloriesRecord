import { formatShortDate } from '../../lib/dates'
import { weeklyVolume, type CoachProgram } from '../../lib/coachProgram'
import { Card, Chip, Lead } from './coachUi'

interface Props {
  program: CoachProgram
  week: number
  currentWeek: number | null
}

/** Tab Settimane: la tabella S1-S6 (pagina 2) come schede, la settimana scelta in evidenza, e il suo volume. */
export function CoachWeeks({ program, week, currentWeek }: Props) {
  const volume = weeklyVolume(program, week)
  const selected = program.weeks.find((item) => item.number === week)
  return (
    <div className="space-y-3">
      <ol className="space-y-2">
        {program.weeks.map((item) => (
          <li
            key={item.number}
            aria-current={item.number === week ? 'true' : undefined}
            className={`rounded-card bg-surface p-4 shadow-[0_1px_3px_rgba(21,23,30,0.08)] ${item.number === week ? 'ring-2 ring-ink' : ''}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[17px] font-extrabold text-green-dark">S{item.number}</span>
              <span className="text-[14px] font-semibold text-ink-2">
                {formatShortDate(item.startDate)} – {formatShortDate(item.endDate)}
              </span>
              {item.number === currentWeek && <Chip tone="green">Questa settimana</Chip>}
              {item.deload && <Chip tone="orange">Scarico</Chip>}
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-[13px]">
              <div>
                <dt className="font-semibold text-muted">RIR principali</dt>
                <dd className="text-[16px] font-extrabold">{item.rirMain}</dd>
              </div>
              <div>
                <dt className="font-semibold text-muted">RIR isolamento</dt>
                <dd className="text-[16px] font-extrabold">{item.rirIsolation}</dd>
              </div>
              <div>
                <dt className="font-semibold text-muted">Salti</dt>
                <dd className="font-semibold">{item.jumps}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[14px]">
              <span className="font-semibold text-muted">Cosa cambia: </span>
              {item.changes}
            </p>
          </li>
        ))}
      </ol>

      <Card>
        <div className="space-y-2 text-[14px] text-ink-2">
          <Lead title="Principali =" text={program.legend.main} />
          <Lead title="Isolamento =" text={program.legend.isolation} />
        </div>
      </Card>

      <Card title={`Serie dirette in S${week}${selected?.deload ? ' (scarico)' : ''}`} id="week-volume-title">
        <ul className="flex flex-wrap gap-1.5">
          {program.weeklyTargets.map((target) => {
            const sets = volume[target.muscle] ?? 0
            return (
              <li key={target.muscle}>
                <Chip>
                  {target.label} <strong className="ml-1 font-extrabold text-green-dark">{sets}</strong>
                  {sets !== target.sets && <span className="ml-1 text-muted">(di solito {target.sets})</span>}
                </Chip>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-[12px] text-muted">Calcolate sommando gli esercizi delle sedute nella settimana scelta.</p>
      </Card>
    </div>
  )
}
