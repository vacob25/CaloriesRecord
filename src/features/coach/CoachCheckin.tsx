import type { CoachProgram } from '../../lib/coachProgram'
import { StopBox } from './CoachGuide'
import { Card } from './coachUi'

/**
 * Tab Check-in (pagina 7). In questo step mostra i testi della scheda; il modulo settimanale (peso medio dalle pesate,
 * energia, sonno, dolore, …), la circonferenza vita, la condivisione su WhatsApp e la checklist dei video sono lo step B.
 */
export function CoachCheckin({ program }: { program: CoachProgram }) {
  return (
    <div className="space-y-3">
      <StopBox program={program} />
      <Card title="Il tuo check-in" id="checkin-title">
        <p className="text-[15px] text-ink-2">{program.checkin.intro}</p>
        <p className="mt-3 text-[13px] font-semibold text-muted">Cosa scrivere per ogni settimana:</p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {program.checkin.columns.map((column) => (
            <li key={column} className="rounded-full border border-line px-2.5 py-1 text-[13px] font-semibold">
              {column}
            </li>
          ))}
        </ul>
        <p className="mt-3 rounded-button bg-bg p-3 text-[13px] text-ink-2">Il modulo da compilare nell’app arriva nel prossimo step.</p>
      </Card>
      <Card title="Ogni settimana" id="every-week-title">
        <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
          {program.checkin.everyWeek.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
      <Card title="Video da mandarmi" id="videos-title">
        <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
          {program.checkin.videos.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
