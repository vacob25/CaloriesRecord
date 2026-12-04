import { Link } from 'react-router-dom'

import { effectiveExercise, groupBySuperset, sessionVolume, type CoachExercise, type CoachProgram, type EffectiveExercise } from '../../lib/coachProgram'
import { Callout, Card, Chip, Lead, Segmented } from './coachUi'

interface Props {
  program: CoachProgram
  storedId: string
  week: number
  sessionId: string
  onSessionChange: (id: string) => void
  expanded: ReadonlySet<string>
  onToggle: (exerciseId: string) => void
}

const KIND_LABEL: Record<CoachExercise['kind'], string> = { main: 'Principale', isolation: 'Isolamento', jump: 'Salti' }

/** Tab Sedute (pagine 3-5): riscaldamento, esercizi riga per riga con i valori della settimana scelta, volume, defaticamento. */
export function CoachSessions({ program, storedId, week, sessionId, onSessionChange, expanded, onToggle }: Props) {
  const session = program.sessions.find((item) => item.id === sessionId) ?? program.sessions[0]
  if (!session) return null
  const items = session.exercises.map((exercise) => effectiveExercise(program, exercise, week))
  const volume = sessionVolume(program, session, week)
  const labels = new Map(program.weeklyTargets.map((target) => [target.muscle, target.label]))
  const deload = program.weeks.find((item) => item.number === week)?.deload ?? false

  return (
    <div className="space-y-3">
      <Segmented
        label="Seduta"
        options={program.sessions.map((item) => ({ value: item.id, label: item.dayLabel.slice(0, 3), hint: item.dayLabel }))}
        value={session.id}
        onChange={onSessionChange}
      />
      <div>
        <p className="text-[12px] font-bold tracking-wide text-green-dark uppercase">{session.dayLabel}</p>
        <h2 className="text-[22px] leading-tight font-extrabold">
          {session.title} <span className="text-[14px] font-semibold text-muted">durata stimata {session.duration}</span>
        </h2>
        <p className="mt-1 text-[13px] text-ink-2">
          Valori della settimana S{week}
          {deload ? ' · scarico' : ''}
        </p>
      </div>

      <Link
        to={`/palestra/allenamento/nuovo?scheda=${encodeURIComponent(storedId)}&sett=${week}&seduta=${session.id}`}
        className="flex min-h-11 w-full items-center justify-center rounded-button bg-green px-4 text-[15px] font-bold text-surface"
      >
        Avvia questa seduta (S{week})
      </Link>

      <Callout>
        <Lead title="Riscaldamento ·" text={session.warmup} />
      </Callout>

      <ol className="space-y-2" aria-label="Esercizi">
        {groupBySuperset(items).map((group) => {
          const letter = group[0]?.exercise.superset
          if (!letter || group.length < 2) {
            return group.map((item) => (
              <li key={item.exercise.id}>
                <ExerciseCard item={item} open={expanded.has(item.exercise.id)} onToggle={() => onToggle(item.exercise.id)} program={program} />
              </li>
            ))
          }
          return (
            <li key={letter} className="rounded-card bg-line/70 p-2">
              <p className="px-2 pt-1 pb-2 text-[13px] font-bold text-ink-2">
                Superserie {letter}: fai un esercizio e subito l’altro, poi recuperi
              </p>
              <ol className="space-y-2">
                {group.map((item) => (
                  <li key={item.exercise.id}>
                    <ExerciseCard item={item} open={expanded.has(item.exercise.id)} onToggle={() => onToggle(item.exercise.id)} program={program} />
                  </li>
                ))}
              </ol>
            </li>
          )
        })}
      </ol>

      <Card title="Volume della seduta (serie)" id="session-volume-title">
        <ul className="flex flex-wrap gap-1.5">
          {session.volume.map((item) => {
            const sets = volume[item.muscle] ?? 0
            return (
              <li key={item.muscle}>
                <Chip>
                  {labels.get(item.muscle) ?? item.muscle} <strong className="ml-1 font-extrabold text-green-dark">{sets}</strong>
                  {sets !== item.sets && <span className="ml-1 text-muted">(di solito {item.sets})</span>}
                </Chip>
              </li>
            )
          })}
        </ul>
      </Card>

      <Callout>
        <Lead title="Defaticamento." text={session.cooldown} />
      </Callout>
    </div>
  )
}

function ExerciseCard({ item, open, onToggle, program }: { item: EffectiveExercise; open: boolean; onToggle: () => void; program: CoachProgram }) {
  const { exercise } = item
  const detailsId = `esercizio-${exercise.id}`
  return (
    <article id={`card-${exercise.id}`} className="rounded-card bg-surface shadow-[0_1px_3px_rgba(21,23,30,0.08)]">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={detailsId} className="block w-full p-4 text-left">
        <span className="flex items-start gap-2">
          <span className="min-w-7 text-[17px] font-extrabold text-green-dark">{exercise.order}</span>
          <span className="flex-1">
            <span className="block text-[16px] leading-snug font-extrabold">
              {item.name}
              {exercise.alternative && <span className="font-semibold text-ink-2"> (alternativa: {exercise.alternative})</span>}
            </span>
            {exercise.modifiers.length > 0 && (
              <span className="mt-1 flex flex-wrap gap-1">
                {exercise.modifiers.map((modifier) => (
                  <Chip key={modifier} tone="orange">
                    {modifier}
                  </Chip>
                ))}
              </span>
            )}
          </span>
          <span aria-hidden="true" className={`text-[18px] text-muted transition-transform ${open ? 'rotate-90' : ''}`}>
            ›
          </span>
        </span>
        <span className="mt-3 flex flex-wrap gap-1.5">
          <Chip tone="ink">
            {item.sets} serie
            {item.deloaded && ` · scarico (da ${item.baseSets})`}
          </Chip>
          <Chip>{item.reps} rip</Chip>
          <Chip tone="green">RIR {item.rir}</Chip>
          {item.weekRir !== null && <Chip>RIR settimana: {item.weekRir}</Chip>}
          <Chip>Recupero {exercise.rest}</Chip>
          <Chip>Tempo {exercise.tempo}</Chip>
          <Chip>{KIND_LABEL[exercise.kind]}</Chip>
        </span>
      </button>
      {open && (
        <div id={detailsId} className="space-y-2 border-t border-line px-4 pt-3 pb-4 text-[15px]">
          <p>
            <span className="font-bold">Note tecniche: </span>
            {exercise.notes}
          </p>
          <p className="text-ink-2">
            <span className="font-bold text-ink">Perché: </span>
            {exercise.why}
          </p>
          {exercise.variants.length > 0 && (
            <p className="text-[13px] text-ink-2">
              <span className="font-bold text-ink">Nelle settimane: </span>
              {describeVariants(exercise, program)}
            </p>
          )}
        </div>
      )}
    </article>
  )
}

/** "S1-S2: Salto … 4×3 · S3-S5: Box jump 4×3 · S6: Salto … 3×3", calcolato da varianti e scheda. */
function describeVariants(exercise: CoachExercise, program: CoachProgram): string {
  const parts: string[] = []
  let start: number | null = null
  let previous = ''
  const flush = (end: number) => {
    if (start === null) return
    parts.push(`${start === end ? `S${start}` : `S${start}-S${end}`}: ${previous}`)
  }
  for (const week of program.weeks) {
    const item = effectiveExercise(program, exercise, week.number)
    const label = `${item.name} ${item.sets}×${item.reps}`
    if (label !== previous) {
      flush(week.number - 1)
      start = week.number
      previous = label
    }
  }
  flush(program.weeks.length)
  return parts.join(' · ')
}
