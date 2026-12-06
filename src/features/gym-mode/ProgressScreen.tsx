import { ScreenHeader } from '../../components/ScreenHeader'
import { useCoachPrograms } from '../../data/queries'
import { useToday } from '../../components/useToday'
import { BodyMapPanel } from './BodyMapPanel'

/** Progressi: per ora la mappa muscolare (ADR-100); grafici, record e segnali arrivano col Prompt 6. */
export function ProgressScreen() {
  const today = useToday()
  const programs = useCoachPrograms()
  const program = (programs.data ?? []).find((item) => item.program !== null)?.program ?? null
  return (
    <>
      <ScreenHeader title="Progressi" />
      <div className="space-y-3 px-5 pt-4">
        <BodyMapPanel program={program} today={today} />
      </div>
    </>
  )
}
