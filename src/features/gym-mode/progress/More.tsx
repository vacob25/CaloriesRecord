import { useState } from 'react'

import { periodSpec } from '../../../lib/bodyMap'
import { weekOn, type CoachProgram } from '../../../lib/coachProgram'
import { addDays } from '../../../lib/dates'
import { daysSinceByMuscle, pushPull, sessionsToCsv, weeklyReport } from '../../../lib/progress'
import { BodyMapPanel } from '../BodyMapPanel'
import { Card } from '../ui'
import { shareFile, shareText } from './share'
import type { ProgressData } from './useProgressData'

/** Mappa, bilanciamento, report settimanale ed esportazione CSV. */
export function More({ program, today, data }: { program: CoachProgram | null; today: string; data: ProgressData }) {
  const [status, setStatus] = useState<string | null>(null)
  const [manual, setManual] = useState<string | null>(null)
  const week = program ? weekOn(program, today) : null
  const spec = periodSpec('week', today, program)
  const month = { from: addDays(today, -27), to: today }
  const weekPush = pushPull(data.sessions, spec.range)
  const monthPush = pushPull(data.sessions, month)
  const days = daysSinceByMuscle(data.sessions, { from: addDays(today, -180), to: today }, today).filter((item) => item.days !== null)

  async function report() {
    if (!program || !week) return
    const text = weeklyReport({ program, week, sessions: data.sessions, progress: data.progression.find((item) => item.week === week.number) ?? null, signals: data.signals, today })
    const result = await shareText(text)
    setManual(result === 'manual' ? text : null)
    setStatus(result === 'copied' ? 'Report copiato.' : null)
  }
  async function csv() {
    const result = await shareFile(`allenamenti-${today}.csv`, 'text/csv', sessionsToCsv(data.sessions))
    setStatus(result === 'downloaded' ? 'File scaricato.' : result === 'manual' ? 'Non riesco a condividere il file da qui.' : null)
  }
  const ratioText = (value: { push: number; pull: number; ratio: number | null }) => (value.ratio === null ? `spinta ${value.push} · tirata ${value.pull}` : `spinta ${value.push} · tirata ${value.pull} (${String(value.ratio).replace('.', ',')}:1)`)

  return (
    <div className="space-y-3">
      <BodyMapPanel program={program} today={today} />
      <Card label="Bilanciamento">
        <h2 className="text-[17px] font-extrabold">Spinta e tirata</h2>
        <p className="mt-1 text-[14px]">Questa settimana: {ratioText(weekPush)}</p>
        <p className="text-[14px]">Ultime 4 settimane: {ratioText(monthPush)}</p>
        <p className="mt-2 text-[12px] text-muted">Destra/sinistra non si può calcolare: l’app non registra il lato degli esercizi unilaterali.</p>
        {days.length > 0 && (
          <>
            <h2 className="mt-3 text-[15px] font-extrabold">Giorni dall’ultimo allenamento</h2>
            <ul className="mt-1 grid grid-cols-2 gap-x-3 text-[14px]">
              {days.map((item) => (
                <li key={item.id} className="flex justify-between">
                  <span>{item.label}</span>
                  <span className="tabular-nums text-ink-2">{item.days}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <Card label="Report ed esportazione">
        <div className="grid gap-2">
          {program && week && (
            <button type="button" onClick={() => void report()} className="min-h-12 rounded-button bg-green text-[15px] font-extrabold text-surface">
              Condividi il report della settimana
            </button>
          )}
          <button type="button" onClick={() => void csv()} className="min-h-12 rounded-button border border-line text-[15px] font-bold">
            Esporta i dati (CSV)
          </button>
        </div>
        {status && <p role="status" className="mt-2 text-[14px] font-semibold">{status}</p>}
        {manual && <textarea readOnly aria-label="Testo da copiare" value={manual} rows={8} className="mt-2 w-full rounded-button border border-line bg-raised p-2 text-[14px]" onFocus={(event) => event.target.select()} />}
        <p className="mt-2 text-[12px] text-muted">Il CSV contiene solo gli allenamenti confermati (una riga per serie).</p>
      </Card>
    </div>
  )
}
