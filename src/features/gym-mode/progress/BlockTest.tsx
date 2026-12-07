import type { CoachProgram } from '../../../lib/coachProgram'
import { formatNumber } from '../../../lib/numbers'
import { blockTest } from '../../../lib/progress'
import type { Session } from '../../../lib/workoutSession'
import { Card } from '../ui'

const text = (value: { weightKg: number | null; reps: number | null } | null) => (value ? `${value.weightKg === null ? '–' : formatNumber(value.weightKg, 1)} kg × ${value.reps ?? '–'}` : 'non fatto')

/** Gli esercizi del test di fine blocco (dalla scheda), settimana iniziale contro finale: pronti per il blocco dopo. */
export function BlockTest({ program, sessions }: { program: CoachProgram; sessions: readonly Session[] }) {
  if (!program.blockTest) return null
  const rows = blockTest(program, sessions)
  return (
    <Card label="Test di fine blocco">
      <h2 className="text-[17px] font-extrabold">
        Test di fine blocco: S{program.blockTest.fromWeek} → S{program.blockTest.toWeek}
      </h2>
      <ul className="mt-2 space-y-2">
        {rows.map((row) => (
          <li key={row.exerciseId} className="rounded-button border border-line p-3 text-[14px]">
            <p className="font-bold">{row.name}</p>
            <p className="text-ink-2">
              S{program.blockTest!.fromWeek}: {text(row.from)} · S{program.blockTest!.toWeek}: {text(row.to)}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  )
}
