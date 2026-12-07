import { Link } from 'react-router-dom'

import { useCompletedSessions } from '../../data/queries'
import { buildBodyMap, periodSpec, targetsOf } from '../../lib/bodyMap'
import type { CoachProgram } from '../../lib/coachProgram'
import { MiniBodyMap } from './BodyMapPanel'
import { Card } from './ui'

/** Mappa muscolare piccola della settimana, in Home Palestra; tocca per aprire quella completa nei Progressi. */
export function HomeBodyMap({ program, today }: { program: CoachProgram | null; today: string }) {
  const spec = periodSpec('week', today, program)
  const sessions = useCompletedSessions(spec.range.from, spec.range.to)
  const data = buildBodyMap(sessions.data ?? [], spec.range, targetsOf(program), spec.weeks)
  return (
    <Card label="Mappa muscolare">
      <Link to="/palestra/progressi" className="block">
        <p className="text-[15px] font-bold">Muscoli della settimana</p>
        <div className="mx-auto mt-2 max-w-[300px]">
          <MiniBodyMap data={data} caption="Grigio: non allenato · tratteggio giallo: sotto il 70 % · rosso: dal 70 % del target" />
        </div>
        <p className="mt-1 text-[13px] font-semibold text-green-dark">Apri la mappa completa</p>
      </Link>
    </Card>
  )
}
