import { useState } from 'react'

import type { CoachProgram } from '../../../lib/coachProgram'
import { coachMessage, type Signal } from '../../../lib/progress'
import { Card } from '../ui'
import { shareText } from './share'

/** Gli avvisi del piano e "scrivi al coach", col testo di "Quando scrivermi" della scheda (copiato così com'è). */
export function Signals({ signals, program, week }: { signals: readonly Signal[]; program: CoachProgram; week: number | null }) {
  const [status, setStatus] = useState<string | null>(null)
  const [manual, setManual] = useState<string | null>(null)
  const when = program.progression.quadrants.find((quadrant) => quadrant.title.toLowerCase().startsWith('quando scrivermi'))

  async function write() {
    const text = coachMessage(signals, week)
    const result = await shareText(text)
    setManual(result === 'manual' ? text : null)
    setStatus(result === 'copied' ? 'Testo copiato: incollalo su WhatsApp.' : null)
  }

  return (
    <div className="space-y-3">
      <Card label="Segnali">
        <h2 className="text-[17px] font-extrabold">{signals.length === 0 ? 'Nessun segnale: tutto nei limiti della scheda' : `${signals.length} ${signals.length === 1 ? 'segnale' : 'segnali'} dal piano`}</h2>
        {signals.length > 0 && (
          <ul className="mt-2 space-y-2">
            {signals.map((signal) => (
              <li key={signal.id} className="rounded-button border-l-4 border-amber bg-raised p-3">
                <p className="text-[15px] font-bold">⚠︎ {signal.title}</p>
                {signal.detail && <p className="text-[13px] text-ink-2">{signal.detail}</p>}
              </li>
            ))}
          </ul>
        )}
        {signals.length > 0 && (
          <button type="button" onClick={() => void write()} className="mt-3 min-h-12 w-full rounded-button bg-green text-[16px] font-extrabold text-surface">
            Scrivi al coach
          </button>
        )}
        {status && <p role="status" className="mt-2 text-[14px] font-semibold">{status}</p>}
        {manual && <textarea readOnly aria-label="Testo da copiare" value={manual} rows={5} className="mt-2 w-full rounded-button border border-line bg-raised p-2 text-[14px]" onFocus={(event) => event.target.select()} />}
      </Card>
      {when && (
        <Card label="Quando scrivere al coach">
          <h2 className="text-[17px] font-extrabold">{when.title}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-ink-2">
            {when.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
