import { useState } from 'react'

import { useCoachProgramActions } from '../../../data/queries'
import { MUSCLE_BARS_LABEL } from './labels'
import { buildBodyMap, periodSpec, targetsOf } from '../../../lib/bodyMap'
import { blockProgress, weekOn, type CoachProgram } from '../../../lib/coachProgram'
import { addDays, formatShortDate } from '../../../lib/dates'
import { averageMinutesBySession, parseMinutes, shiftBlock } from '../../../lib/progress'
import { Card, Chip, numberClass } from '../ui'
import { BlockTest } from './BlockTest'
import type { ProgressData } from './useProgressData'

/** Panoramica del blocco: settimana, aderenza, doppia progressione, serie contro target, durata delle sedute. */
export function Overview({ program, today, data }: { program: CoachProgram; today: string; data: ProgressData }) {
  const progress = blockProgress(program, today)
  const week = weekOn(program, today)
  const spec = periodSpec('week', today, program)
  const targets = targetsOf(program)
  const now = buildBodyMap(data.sessions, spec.range, targets, 1)
  const before = spec.previous ? buildBodyMap(data.sessions, spec.previous, targets, 1) : null
  const minutes = averageMinutesBySession(data.sessions)
  const adh = data.adherence
  const thisWeekProgress = week ? data.progression.find((item) => item.week === week.number) : undefined

  return (
    <div className="space-y-3">
      <Card label="Il blocco">
        <p className="text-[13px] font-semibold text-muted">{program.title}</p>
        <p className="text-[24px] leading-tight font-extrabold">
          {week ? `Settimana ${week.number} di ${program.weeksCount}` : progress.status === 'before' ? `Inizia il ${formatShortDate(program.startDate)}` : 'Blocco concluso'}
        </p>
        {adh && (
          <p className="mt-1 text-[15px]">
            Aderenza: <span className="font-extrabold">{adh.done}</span> sedute su {adh.planned} previste finora
          </p>
        )}
        {adh && adh.missed.length > 0 && <ShiftBlock program={program} today={today} weekNumber={week?.number ?? program.weeksCount} missed={adh.missed.map((item) => `S${item.week} ${item.title}`)} />}
      </Card>

      <Card label="Doppia progressione">
        <h2 className="text-[17px] font-extrabold">Ogni settimana, almeno una rip. o un kg in più</h2>
        {data.progression.length === 0 ? (
          <p className="mt-1 text-[14px] text-muted">Appena fai qualche allenamento qui vedi se stai progredendo.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Settimane">
            {data.progression.map((item) => (
              <li key={item.week}>
                <Chip tone={item.state === 'ok' ? 'accent' : 'plain'}>
                  S{item.week} {item.state === 'ok' ? '✓' : item.state === 'miss' ? '✗' : item.state === 'baseline' ? 'base' : '–'}
                </Chip>
              </li>
            ))}
          </ul>
        )}
        {thisWeekProgress && thisWeekProgress.state === 'ok' && <p className="mt-2 text-[14px] font-semibold text-green-dark">Questa settimana: migliorati {thisWeekProgress.improved.join(', ')}.</p>}
        {thisWeekProgress && thisWeekProgress.state === 'miss' && <p className="mt-2 text-[14px] font-semibold">Questa settimana nessun esercizio ha una rip. o un kg in più (per ora).</p>}
      </Card>

      <Card label="Serie contro target">
        <h2 className="text-[17px] font-extrabold">Serie dirette della settimana</h2>
        <ul className="mt-2 space-y-2">
          {program.weeklyTargets.map((target) => {
            const isJumps = target.muscle === 'salti'
            const regionKey = MUSCLE_BARS_LABEL.regionOf(target.muscle)
            const sets = isJumps ? now.jumps.sets : regionKey ? now.regions[regionKey].sets : 0
            const previous = isJumps ? null : regionKey && before ? before.regions[regionKey].sets : null
            return (
              <li key={target.muscle}>
                <div className="flex justify-between gap-2 text-[14px]">
                  <span>{target.label}</span>
                  <span className="tabular-nums">
                    <span className="font-extrabold">{sets}</span>/{target.sets}
                    {previous !== null && <span className="text-muted"> · scorsa {previous}</span>}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  <div className="h-full" style={{ width: `${Math.min(100, (sets / Math.max(1, target.sets)) * 100)}%`, background: sets / Math.max(1, target.sets) >= 0.7 ? 'var(--color-heat)' : 'var(--color-amber)' }} />
                </div>
              </li>
            )
          })}
        </ul>
      </Card>

      <Card label="Durata delle sedute">
        <h2 className="text-[17px] font-extrabold">Tempo medio contro stimato</h2>
        <ul className="mt-2 space-y-1 text-[15px]">
          {program.sessions.map((session) => {
            const real = minutes.get(session.id)
            const estimated = parseMinutes(session.duration)
            return (
              <li key={session.id} className="flex justify-between gap-2">
                <span>
                  {session.dayLabel} · {session.title}
                </span>
                <span className="tabular-nums">
                  {real ? <span className={`${numberClass} text-[18px]`}>{real.minutes}′</span> : '–'}
                  {estimated !== null && <span className="text-muted"> / ~{estimated}′</span>}
                </span>
              </li>
            )
          })}
        </ul>
      </Card>

      <BlockTest program={program} sessions={data.sessions} />
    </div>
  )
}

function ShiftBlock({ program, today, weekNumber, missed }: { program: CoachProgram; today: string; weekNumber: number; missed: string[] }) {
  const { save } = useCoachProgramActions()
  const [days, setDays] = useState(1)
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-3 rounded-button border border-line bg-raised p-3">
      <p className="text-[14px] font-semibold">Sedute saltate: {missed.join(', ')}.</p>
      <p className="text-[13px] text-ink-2">Non si recuperano il giorno dopo: il blocco si allunga e le settimane successive scorrono.</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-2 min-h-11 rounded-button border border-line px-3 text-[14px] font-bold">
          Sposta il blocco
        </button>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Un giorno in meno" onClick={() => setDays((value) => Math.max(1, value - 1))} className="size-11 rounded-button border border-line text-[20px] font-extrabold">−</button>
            <span className={`${numberClass} min-w-20 text-center text-[24px]`}>{days} {days === 1 ? 'giorno' : 'giorni'}</span>
            <button type="button" aria-label="Un giorno in più" onClick={() => setDays((value) => Math.min(14, value + 1))} className="size-11 rounded-button border border-line text-[20px] font-extrabold">+</button>
          </div>
          <p className="text-[13px] text-ink-2">Il blocco finirà il {formatShortDate(addDays(program.endDate, days))} invece del {formatShortDate(program.endDate)}.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded-button border border-line text-[14px] font-bold">Annulla</button>
            <button type="button" disabled={save.isPending} onClick={() => save.mutate(shiftBlock(program, weekNumber, days, today), { onSuccess: () => setOpen(false) })} className="min-h-11 rounded-button bg-green text-[14px] font-extrabold text-surface disabled:opacity-60">Sposta</button>
          </div>
          {save.isError && <p role="alert" className="text-[13px] font-semibold">⚠︎ Non salvato. Riprova.</p>}
        </div>
      )}
    </div>
  )
}
