import { useState } from 'react'

import type { CoachProgram } from '../../../lib/coachProgram'
import { formatNumber } from '../../../lib/numbers'
import { STATUS_TEXT, exerciseHeadline, exerciseRecords, exerciseStatus, type ExerciseSeries } from '../../../lib/progress'
import { Chip } from '../ui'
import { LineChart } from './LineChart'

/** Gli esercizi: stato, titolo con la conclusione, e (al tocco) grafici di carico, ripetizioni, e1RM e volume, record e ultima volta. */
export function Exercises({ series, program }: { series: readonly ExerciseSeries[]; program: CoachProgram | null }) {
  const [open, setOpen] = useState<string | null>(null)
  const testIds = new Set(program?.blockTest?.exerciseIds ?? [])
  const sorted = [...series].sort((a, b) => b.points[b.points.length - 1]!.date.localeCompare(a.points[a.points.length - 1]!.date))
  if (sorted.length === 0) return <p className="rounded-card border border-line p-4 text-[15px] text-ink-2">Qui compaiono gli esercizi dopo il primo allenamento confermato: grafici di carico, ripetizioni, e1RM e volume.</p>
  return (
    <ul className="space-y-2">
      {sorted.map((item) => {
        const status = exerciseStatus(item.points)
        const last = item.points[item.points.length - 1]!
        const records = exerciseRecords(item.points)
        const isOpen = open === item.id
        return (
          <li key={item.id} className="rounded-card border border-line bg-surface p-3">
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : item.id)} className="block min-h-11 w-full text-left">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-extrabold">{exerciseHeadline(item)}</span>
              </span>
              <span className="mt-1 flex flex-wrap gap-2">
                <Chip tone={status === 'growing' ? 'accent' : 'plain'}>{STATUS_TEXT[status]}</Chip>
                {item.planExerciseId && testIds.has(item.planExerciseId) && <Chip tone="accent">Test di fine blocco</Chip>}
              </span>
              <span className="mt-1 block text-[13px] text-ink-2">
                Ultima volta: {last.topWeightKg === null ? '–' : `${formatNumber(last.topWeightKg, 1)} kg`} × {last.repsAtTop ?? '–'} · {last.workSets} serie
              </span>
            </button>
            {isOpen && (
              <div className="mt-3 space-y-3">
                <LineChart title={`Carico massimo: ${item.name}`} unit="kg" points={item.points.filter((point) => point.topWeightKg !== null).map((point) => ({ date: point.date, value: point.topWeightKg! }))} />
                <LineChart title="Ripetizioni al carico massimo" unit="rip." points={item.points.filter((point) => point.repsAtTop !== null).map((point) => ({ date: point.date, value: point.repsAtTop! }))} />
                <LineChart title="Massimale stimato (e1RM)" unit="kg" points={item.points.filter((point) => point.e1rm !== null).map((point) => ({ date: point.date, value: point.e1rm! }))} />
                <LineChart title="Volume per allenamento" unit="kg" points={item.points.map((point) => ({ date: point.date, value: point.volumeKg }))} />
                <p className="text-[14px]">
                  Record: {records.weightKg === null ? '–' : `${formatNumber(records.weightKg, 1)} kg`} di carico · e1RM {records.e1rm === null ? '–' : `${formatNumber(records.e1rm, 1)} kg`} · volume {records.volumeKg === null ? '–' : `${formatNumber(records.volumeKg, 0)} kg`}
                </p>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
