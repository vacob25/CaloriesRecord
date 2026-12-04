import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { ScreenHeader } from '../../components/ScreenHeader'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/States'
import { inputClass } from '../../components/ui'
import { useToday } from '../../components/useToday'
import { errorMessage } from '../../data/dbErrors'
import { useCoachPrograms } from '../../data/queries'
import { defaultWeekNumber, nextWorkout, searchProgram, weekOn, type CoachProgram, type SearchHit } from '../../lib/coachProgram'
import { CoachCheckin } from './CoachCheckin'
import { CoachGuide } from './CoachGuide'
import { CoachOverview } from './CoachOverview'
import { CoachSessions } from './CoachSessions'
import { CoachWeeks } from './CoachWeeks'
import { Segmented } from './coachUi'

const TABS = [
  { value: 'panoramica', label: 'Panoramica' },
  { value: 'settimane', label: 'Settimane' },
  { value: 'sedute', label: 'Sedute' },
  { value: 'guida', label: 'Guida' },
  { value: 'checkin', label: 'Check-in' },
] as const
type Tab = (typeof TABS)[number]['value']
const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.value === value)

/** /palestra/scheda-coach/:id — la scheda del coach in tab. Tab, settimana e seduta stanno nell'indirizzo: "indietro" li ricorda. */
export function CoachProgramScreen() {
  const { id } = useParams()
  const programs = useCoachPrograms()
  const stored = programs.data?.find((item) => item.id === id)

  if (programs.isPending) return <ListSkeleton rows={3} />
  if (!stored) {
    return (
      <>
        <ScreenHeader title="Scheda del coach" backTo="/palestra/scheda-coach" />
        {programs.isError ? (
          <ErrorState message={errorMessage(programs.error)} onRetry={() => void programs.refetch()} />
        ) : (
          <EmptyState text="Questa scheda non c’è più.">
            <Link to="/palestra/scheda-coach" className="font-semibold text-green-dark underline">
              Torna alle schede
            </Link>
          </EmptyState>
        )}
      </>
    )
  }
  if (!stored.program) {
    return (
      <>
        <ScreenHeader title={stored.title} backTo="/palestra/scheda-coach" />
        <EmptyState text="Il file salvato non si legge più con questa versione dell’app. Importalo di nuovo." />
      </>
    )
  }
  return <ProgramView program={stored.program} storedId={stored.id} />
}

function ProgramView({ program, storedId }: { program: CoachProgram; storedId: string }) {
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  // Card da portare in vista dopo aver aperto un risultato della ricerca (si legge quando la card è disegnata).
  const scrollTo = useRef<string | null>(null)

  const tab: Tab = isTab(params.get('tab')) ? (params.get('tab') as Tab) : 'panoramica'
  const weekParam = Number(params.get('sett'))
  const week = program.weeks.some((item) => item.number === weekParam) ? weekParam : defaultWeekNumber(program, today)
  const sessionParam = params.get('seduta')
  const sessionId =
    sessionParam && program.sessions.some((item) => item.id === sessionParam)
      ? sessionParam
      : (nextWorkout(program, today)?.session.id ?? program.sessions[0]?.id ?? '')
  const currentWeek = weekOn(program, today)?.number ?? null
  const hits = useMemo(() => searchProgram(program, query), [program, query])

  function update(next: { tab?: Tab; sett?: number; seduta?: string }) {
    const merged = new URLSearchParams(params)
    if (next.tab) merged.set('tab', next.tab)
    if (next.sett) merged.set('sett', String(next.sett))
    if (next.seduta) merged.set('seduta', next.seduta)
    setParams(merged, { replace: true })
  }

  function toggle(exerciseId: string) {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(exerciseId)) next.delete(exerciseId)
      else next.add(exerciseId)
      return next
    })
  }

  function openHit(hit: SearchHit) {
    setQuery('')
    if (hit.exerciseId && hit.sessionId) {
      setExpanded((previous) => new Set(previous).add(hit.exerciseId ?? ''))
      update({ tab: 'sedute', seduta: hit.sessionId })
      scrollTo.current = `card-${hit.exerciseId}`
      return
    }
    if (hit.sessionId) return update({ tab: 'sedute', seduta: hit.sessionId })
    if (hit.where.startsWith('Settimane')) return update({ tab: 'settimane', sett: Number(hit.title.slice(1)) || undefined })
    if (hit.where.startsWith('Check-in')) return update({ tab: 'checkin' })
    if (hit.where.startsWith('Panoramica')) return update({ tab: 'panoramica' })
    update({ tab: 'guida' })
  }

  useEffect(() => {
    if (!scrollTo.current) return
    document.getElementById(scrollTo.current)?.scrollIntoView({ block: 'start' })
    scrollTo.current = null
  }, [query, tab, sessionId, expanded])

  return (
    <>
      <ScreenHeader title={program.title} backTo="/palestra/scheda-coach" />
      <div className="space-y-3 px-5 pt-3 pb-6">
        <div>
          <label htmlFor="coach-search" className="sr-only">
            Cerca negli esercizi e nelle note
          </label>
          <input
            id="coach-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cerca esercizi e note"
            className={`${inputClass} !mt-0`}
          />
        </div>

        {query.trim() !== '' ? (
          <SearchResults hits={hits} onOpen={openHit} />
        ) : (
          <>
            <nav aria-label="Sezioni della scheda" className="-mx-5 overflow-x-auto px-5">
              <div className="flex w-max gap-1.5">
                <Segmented label="Sezione" options={[...TABS]} value={tab} onChange={(value) => update({ tab: value })} />
              </div>
            </nav>
            {(tab === 'settimane' || tab === 'sedute' || tab === 'checkin') && (
              <Segmented
                label="Settimana"
                options={program.weeks.map((item) => ({ value: item.number, label: `S${item.number}`, hint: item.number === currentWeek ? 'questa settimana' : undefined }))}
                value={week}
                highlight={currentWeek ?? undefined}
                onChange={(value) => update({ sett: value })}
              />
            )}
            {tab === 'panoramica' && <CoachOverview program={program} storedId={storedId} today={today} onOpenSession={(seduta, sett) => update({ tab: 'sedute', seduta, sett })} />}
            {tab === 'settimane' && <CoachWeeks program={program} week={week} currentWeek={currentWeek} />}
            {tab === 'sedute' && (
              <CoachSessions program={program} storedId={storedId} week={week} sessionId={sessionId} onSessionChange={(seduta) => update({ seduta })} expanded={expanded} onToggle={toggle} />
            )}
            {tab === 'guida' && <CoachGuide program={program} />}
            {tab === 'checkin' && <CoachCheckin program={program} today={today} week={week} currentWeek={currentWeek} />}
          </>
        )}
      </div>
    </>
  )
}

function SearchResults({ hits, onOpen }: { hits: SearchHit[]; onOpen: (hit: SearchHit) => void }) {
  if (hits.length === 0) return <p className="pt-2 text-[15px] text-ink-2">Nessun risultato.</p>
  return (
    <section aria-label="Risultati della ricerca">
      <p role="status" className="text-[13px] font-semibold text-muted">
        {hits.length === 1 ? '1 risultato' : `${hits.length} risultati`}
      </p>
      <ul className="mt-2 space-y-2">
        {hits.map((hit, index) => (
          <li key={`${hit.where}-${hit.title}-${index}`}>
            <button type="button" onClick={() => onOpen(hit)} className="block w-full rounded-card bg-surface p-3 text-left shadow-[0_1px_3px_rgba(21,23,30,0.08)]">
              <span className="block text-[12px] font-bold text-green-dark uppercase">{hit.where}</span>
              <span className="block text-[15px] font-bold">{hit.title}</span>
              <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{hit.snippet}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
