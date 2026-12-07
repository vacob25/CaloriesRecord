import { useSearchParams } from 'react-router-dom'

import { ScreenHeader } from '../../components/ScreenHeader'
import { useToday } from '../../components/useToday'
import { ErrorState } from '../../components/States'
import { errorMessage } from '../../data/dbErrors'
import { useCoachPrograms } from '../../data/queries'
import { weekOn } from '../../lib/coachProgram'
import { Segmented } from '../coach/coachUi'
import { Exercises } from './progress/Exercises'
import { More } from './progress/More'
import { Overview } from './progress/Overview'
import { Signals } from './progress/Signals'
import { useProgressData } from './progress/useProgressData'
import { Card } from './ui'

const TABS = ['panoramica', 'esercizi', 'segnali', 'altro'] as const
type Tab = (typeof TABS)[number]
const LABEL: Record<Tab, string> = { panoramica: 'Blocco', esercizi: 'Esercizi', segnali: 'Segnali', altro: 'Altro' }

/** Progressi (ADR-101): panoramica del blocco, esercizi con grafici, segnali dal piano, mappa e esportazioni. Solo allenamenti confermati. */
export function ProgressScreen() {
  const today = useToday()
  const programs = useCoachPrograms()
  const program = (programs.data ?? []).find((item) => item.program !== null)?.program ?? null
  const data = useProgressData(program, today)
  const [params, setParams] = useSearchParams()
  const raw = params.get('t')
  const tab: Tab = TABS.find((item) => item === raw) ?? 'panoramica'
  const week = program ? weekOn(program, today) : null

  return (
    <>
      <ScreenHeader title="Progressi" />
      <div className="space-y-3 px-5 pt-4">
        <Segmented
          label="Sezione"
          options={TABS.map((item) => ({ value: item, label: LABEL[item], hint: item === 'segnali' && data.signals.length > 0 ? `${data.signals.length}` : undefined }))}
          value={tab}
          onChange={(value) => setParams({ t: value }, { replace: true })}
        />
        {programs.isError && <ErrorState message={errorMessage(programs.error)} onRetry={() => void programs.refetch()} />}
        {data.isError && <ErrorState message={errorMessage(data.error)} onRetry={data.refetch} />}
        {programs.isPending ? (
          <div role="status" aria-label="Caricamento" className="h-40 animate-pulse rounded-card bg-surface" />
        ) : (
          <>
            {tab === 'panoramica' && (program ? <Overview program={program} today={today} data={data} /> : <NoProgram />)}
            {tab === 'esercizi' && <Exercises series={data.series} program={program} />}
            {tab === 'segnali' && (program ? <Signals signals={data.signals} program={program} week={week?.number ?? null} /> : <NoProgram />)}
            {tab === 'altro' && <More program={program} today={today} data={data} />}
          </>
        )}
      </div>
    </>
  )
}

function NoProgram() {
  return (
    <Card label="Nessuna scheda">
      <p className="text-[15px] font-bold">Importa la scheda del coach</p>
      <p className="mt-1 text-[14px] text-ink-2">Settimana, aderenza, target e segnali si calcolano sulla scheda.</p>
    </Card>
  )
}
