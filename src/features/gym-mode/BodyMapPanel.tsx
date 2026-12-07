import { useState } from 'react'

import { ErrorState } from '../../components/States'
import { errorMessage } from '../../data/dbErrors'
import { useCompletedSessions } from '../../data/queries'
import { LEVEL_TEXT, REGIONS, PERIOD_LABEL, buildBodyMap, daysAgoText, periodSpec, targetsOf, trendOf, type Period, type RegionId, type View } from '../../lib/bodyMap'
import type { CoachProgram } from '../../lib/coachProgram'
import { addDays } from '../../lib/dates'
import { formatNumber } from '../../lib/numbers'
import { BodyMap } from './BodyMap'
import { Card, numberClass } from './ui'

const PERIODS: Period[] = ['session', 'week', '4weeks', 'block']
const pctText = (ratio: number | null) => (ratio === null ? '–' : `${Math.round(ratio * 100)} %`)

/** Mappa del corpo con filtro del periodo e pannello del muscolo toccato. Solo allenamenti confermati. */
export function BodyMapPanel({ program, today }: { program: CoachProgram | null; today: string }) {
  const [period, setPeriod] = useState<Period>('week')
  const [view, setView] = useState<View>('front')
  const [selected, setSelected] = useState<RegionId | null>(null)

  // Una sola richiesta copre il periodo, quello prima per il trend e (per "Questa seduta") le ultime 4 settimane.
  const recent = useCompletedSessions(addDays(today, -28), today)
  const latest = [...(recent.data ?? [])].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
  const spec = periodSpec(period, today, program, latest?.date)
  const wide = periodSpec('4weeks', today, program)
  const from = [spec.range.from, spec.previous?.from ?? spec.range.from, wide.range.from].sort()[0]!
  const sessions = useCompletedSessions(from, spec.range.to > today ? spec.range.to : today)

  if (sessions.isError) return <ErrorState message={errorMessage(sessions.error)} onRetry={() => void sessions.refetch()} />
  const targets = targetsOf(program)
  const data = buildBodyMap(sessions.data ?? [], spec.range, targets, spec.weeks)
  const before = spec.previous ? buildBodyMap(sessions.data ?? [], spec.previous, targets, spec.weeks) : null
  const stat = selected ? data.regions[selected] : null
  const region = selected ? REGIONS.find((item) => item.id === selected) : null
  const previousSets = selected && before ? before.regions[selected].sets : null
  const trend = stat ? trendOf(stat.sets, previousSets) : null

  return (
    <Card label="Mappa muscolare">
      <div role="group" aria-label="Periodo" className="mb-3 grid grid-cols-2 gap-2">
        {PERIODS.map((item) => (
          <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)} className={`min-h-11 rounded-button border px-2 text-[13px] font-bold ${period === item ? 'border-green bg-green-tint text-green-dark' : 'border-line'}`}>
            {PERIOD_LABEL[item]}
          </button>
        ))}
      </div>
      {program === null && <p className="mb-2 text-[13px] text-muted">Importa la scheda del coach: i colori si calcolano sui suoi target settimanali.</p>}

      <div className="grid grid-cols-[1fr_auto] items-start gap-3">
        <BodyMap data={data} view={view} onViewChange={setView} selected={selected} onSelect={setSelected} />
        {data.jumps.target !== null && (
          <div className="w-20 rounded-button border border-line p-2 text-center" aria-label={`Salti: ${data.jumps.sets} serie su ${Math.round(data.jumps.target)}. ${LEVEL_TEXT[data.jumps.level]}`}>
            <p className="text-[11px] font-semibold text-muted">Salti</p>
            <p className={`${numberClass} text-[22px]`}>
              {data.jumps.sets}/{Math.round(data.jumps.target)}
            </p>
            <div className="mt-1 h-2 rounded-full" style={{ background: data.jumps.level === 'none' ? 'var(--color-line)' : data.jumps.level === 'partial' ? 'var(--color-amber)' : data.jumps.level === 'full' ? 'var(--color-heat)' : 'var(--color-heat-strong)' }} />
          </div>
        )}
      </div>

      <Legend />

      {stat && region && (
        <section aria-label={`Dettaglio ${region.label}`} className="mt-3 rounded-button border border-line bg-raised p-3">
          <p className="text-[17px] font-extrabold">{region.label}</p>
          <p className="text-[15px]">
            <span className={`${numberClass} text-[24px]`}>{stat.sets}</span>
            {stat.target !== null ? ` serie su ${formatNumber(stat.target, 0)} · ${pctText(stat.ratio)}` : ' serie'}
          </p>
          <p className="text-[13px] font-semibold text-ink-2">{LEVEL_TEXT[stat.level]}</p>
          {stat.exercises.length > 0 && <p className="mt-1 text-[14px]">Ultimi esercizi: {stat.exercises.join(', ')}</p>}
          <p className="text-[14px]">Ultimo allenamento: {stat.lastDate ? daysAgoText(stat.lastDate, today) : 'nessuno in questo periodo'}</p>
          {trend && previousSets !== null && (
            <p className="text-[14px]">
              Andamento: {trend === 'up' ? '↑ più' : trend === 'down' ? '↓ meno' : '= uguale'} del periodo prima ({previousSets} serie)
            </p>
          )}
        </section>
      )}

      <ul className="mt-3 space-y-1 text-[14px]" aria-label="Elenco dei muscoli">
        {REGIONS.map((item) => {
          const row = data.regions[item.id]
          return (
            <li key={item.id}>
              <button type="button" onClick={() => { setSelected(item.id); setView(item.views[0]!) }} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-button px-2 text-left active:bg-raised">
                <span>{item.label}</span>
                <span className="tabular-nums text-ink-2">
                  {row.sets}
                  {row.target !== null ? `/${formatNumber(row.target, 0)} · ${pctText(row.ratio)}` : ' · senza target'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {sessions.isPending && <p role="status" className="mt-2 text-[13px] text-muted">Carico gli allenamenti…</p>}
    </Card>
  )
}

function Legend() {
  const item = (color: string, text: string, hatch = false) => (
    <li className="flex items-center gap-2">
      <span className="size-4 rounded-sm border border-line" style={{ background: hatch ? `repeating-linear-gradient(45deg, ${color} 0 3px, transparent 3px 6px)` : color }} aria-hidden="true" />
      {text}
    </li>
  )
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-ink-2" aria-label="Legenda">
      {item('var(--color-heat-none)', 'Non allenato')}
      {item('var(--color-amber)', '1–69 % del target', true)}
      {item('var(--color-heat)', '≥ 70 % del target')}
      {item('var(--color-heat-strong)', 'Oltre il 100 %')}
    </ul>
  )
}

/** Versione piccola (Home e riepilogo seduta): le due viste affiancate e una riga di testo, senza interazione. */
export function MiniBodyMap({ data, caption }: { data: ReturnType<typeof buildBodyMap>; caption: string }) {
  const worked = REGIONS.filter((region) => data.regions[region.id].sets > 0)
  return (
    <div>
      <BodyMap data={data} view="front" mini />
      <p className="mt-1 text-center text-[13px] text-ink-2">{caption}</p>
      <p className="sr-only">
        {worked.length === 0 ? 'Nessun muscolo allenato.' : worked.map((region) => `${region.label}: ${data.regions[region.id].sets} serie, ${LEVEL_TEXT[data.regions[region.id].level]}.`).join(' ')}
      </p>
    </div>
  )
}
