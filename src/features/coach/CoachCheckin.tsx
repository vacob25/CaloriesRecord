import { useState } from 'react'

import { Field } from '../../components/Field'
import { ErrorState, FormMessage, ListSkeleton } from '../../components/States'
import { inputClass, primaryButtonClass, secondaryButtonClass } from '../../components/ui'
import { errorMessage } from '../../data/dbErrors'
import { useCheckinActions, useCoachCheckins, useVideoChecks, useWaist, useWeights } from '../../data/queries'
import {
  asksWaist,
  averageWeekWeight,
  formatCheckinText,
  formFromValues,
  measurementDay,
  PERFORMANCE_LABEL,
  PERFORMANCE_SYMBOL,
  validateCheckin,
  type CheckinField,
  type CheckinForm,
  type Performance,
  type CheckinValues,
} from '../../lib/coachCheckin'
import type { CoachProgram } from '../../lib/coachProgram'
import { formatShortDate } from '../../lib/dates'
import { formatNumber } from '../../lib/numbers'
import { StopBox } from './CoachGuide'
import { Card, Chip, Callout } from './coachUi'

interface Props {
  program: CoachProgram
  today: string
  week: number
  currentWeek: number | null
}

/** Tab Check-in (pagina 7): il modulo della settimana scelta, la condivisione per WhatsApp, i check-in salvati e i video da mandare. */
export function CoachCheckin({ program, today, week, currentWeek }: Props) {
  return (
    <div className="space-y-3">
      <StopBox program={program} />
      <CheckinCard key={week} program={program} today={today} week={week} currentWeek={currentWeek} />
      <SavedList program={program} />
      <VideosCard program={program} currentWeek={currentWeek} />
      {program.checkin.everyWeek.length > 0 && (
        <Card title="Ogni settimana" id="every-week-title">
          <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
            {program.checkin.everyWeek.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

/** Scala di numeri a pulsanti (energia 1-5, dolore 0-10…): un tocco sul valore scelto lo toglie. */
function ScaleField({ id, label, hint, min, max, value, error, onChange }: { id: string; label: string; hint?: string; min: number; max: number; value: string; error?: string; onChange: (value: string) => void }) {
  const values = Array.from({ length: max - min + 1 }, (_, index) => min + index)
  return (
    <div>
      <p id={`${id}-label`} className="text-[13px] font-semibold text-ink-2">
        {label}
      </p>
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
      <div role="group" aria-labelledby={`${id}-label`} className="mt-1.5 flex flex-wrap gap-1.5">
        {values.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === String(option)}
            onClick={() => onChange(value === String(option) ? '' : String(option))}
            className={`min-h-11 min-w-11 rounded-full px-3 text-[15px] font-bold tabular-nums ${value === String(option) ? 'bg-ink text-surface' : 'border border-line bg-surface text-ink-2'}`}
          >
            {option}
          </button>
        ))}
      </div>
      {error && <p className="mt-1 text-[13px] font-semibold text-ink">⚠︎ {error}</p>}
    </div>
  )
}

function CheckinCard({ program, today, week, currentWeek }: Props) {
  const info = program.weeks.find((item) => item.number === week)
  const start = info?.startDate ?? today
  const end = info?.endDate ?? today
  const programKey = program.id
  const askWaist = asksWaist(program, week)

  const checkins = useCoachCheckins(programKey)
  const waist = useWaist(start, end)
  const weights = useWeights(start)
  const actions = useCheckinActions(programKey)

  // Quello che l'utente ha cambiato; il resto viene dal salvato e, per il peso, dalle pesate della settimana.
  const [edits, setEdits] = useState<Partial<CheckinForm>>({})
  const [errors, setErrors] = useState<Partial<Record<CheckinField, string>>>({})
  const [status, setStatus] = useState<string | null>(null)
  const [manualText, setManualText] = useState<string | null>(null)

  if (checkins.isPending || waist.isPending) return <ListSkeleton rows={2} />
  // Errore solo se non c'è nessun dato da mostrare: se una riletta dopo un salvataggio fallisce, il modulo resta com'è.
  if ((checkins.isError && checkins.data === undefined) || (waist.isError && waist.data === undefined)) {
    return <ErrorState message={errorMessage(checkins.error ?? waist.error)} onRetry={() => void Promise.all([checkins.refetch(), waist.refetch()])} />
  }

  const saved = checkins.data?.find((item) => item.week === week)?.values ?? null
  const savedWaist = waist.data?.at(-1)?.cm ?? null
  const prefill = averageWeekWeight(weights.data ?? [], start, end)
  const base = formFromValues(saved, savedWaist)
  if (base.avgWeight === '' && prefill) base.avgWeight = formatNumber(prefill.kg, 1)
  const form: CheckinForm = { ...base, ...edits }
  const set = (field: CheckinField) => (value: string) => {
    setEdits((previous) => ({ ...previous, [field]: value }))
    setStatus(null)
  }

  function check() {
    const result = validateCheckin(form, askWaist)
    if (!result.ok) {
      setErrors(result.errors)
      return null
    }
    setErrors({})
    return result
  }

  function handleSave() {
    const result = check()
    if (!result) return
    actions.save.mutate(
      { week, values: result.values, waist: result.waistCm === null ? null : { day: measurementDay(today, start, end), cm: result.waistCm } },
      {
        onSuccess: () => {
          setEdits({})
          setStatus('Check-in salvato.')
        },
      },
    )
  }

  async function handleShare() {
    const result = check()
    if (!result) return
    const text = formatCheckinText(program, week, result.values, result.waistCm)
    setManualText(null)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text })
        return
      } catch (error) {
        // L'utente ha chiuso il foglio di condivisione: nessun messaggio.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Testo copiato: incollalo su WhatsApp.')
    } catch {
      // Né condivisione né appunti: il testo si mostra da selezionare e copiare a mano.
      setManualText(text)
    }
  }

  const performance = form.performance as Performance | ''
  return (
    <Card title={`Check-in S${week}`} id="checkin-title">
      <p className="text-[13px] text-ink-2">
        {formatShortDate(start)} – {formatShortDate(end)}
        {week === currentWeek ? ' · questa settimana' : ''}. {program.checkin.intro}
      </p>
      <div className="mt-4 space-y-4">
        <Field
          id="checkin-weight"
          label="Peso medio"
          suffix="kg"
          inputMode="decimal"
          value={form.avgWeight}
          error={errors.avgWeight}
          hint={
            prefill
              ? `Precompilato dalle pesate di Peso (media di ${prefill.count} ${prefill.count === 1 ? 'pesata' : 'pesate'} della settimana). Puoi cambiarlo.`
              : 'Media del peso a digiuno di 3 mattine. Nessuna pesata in questa settimana: scrivila tu o registrala in Peso.'
          }
          onChange={(event) => set('avgWeight')(event.target.value)}
        />
        <ScaleField id="checkin-energy" label="Energia (1 = pessimo, 5 = ottimo)" min={1} max={5} value={form.energy} error={errors.energy} onChange={set('energy')} />
        <Field id="checkin-sleep" label="Sonno" suffix="ore" inputMode="decimal" value={form.sleepHours} error={errors.sleepHours} onChange={(event) => set('sleepHours')(event.target.value)} />
        <ScaleField id="checkin-sleep-quality" label="Qualità del sonno (1-5)" min={1} max={5} value={form.sleepQuality} error={errors.sleepQuality} onChange={set('sleepQuality')} />
        <ScaleField id="checkin-pain" label="Dolore (0 = nessuno, 10 = massimo)" min={0} max={10} value={form.painLevel} error={errors.painLevel} onChange={set('painLevel')} />
        <Field id="checkin-pain-where" label="Dove fa male" maxLength={100} value={form.painWhere} error={errors.painWhere} onChange={(event) => set('painWhere')(event.target.value)} />
        <div>
          <p id="checkin-performance-label" className="text-[13px] font-semibold text-ink-2">
            Performance rispetto alla settimana scorsa
          </p>
          <div role="group" aria-labelledby="checkin-performance-label" className="mt-1.5 flex gap-1.5">
            {(Object.keys(PERFORMANCE_SYMBOL) as Performance[]).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={performance === option}
                aria-label={PERFORMANCE_LABEL[option]}
                onClick={() => set('performance')(performance === option ? '' : option)}
                className={`min-h-11 min-w-14 rounded-full px-4 text-[18px] font-bold ${performance === option ? 'bg-ink text-surface' : 'border border-line bg-surface text-ink-2'}`}
              >
                {PERFORMANCE_SYMBOL[option]}
              </button>
            ))}
          </div>
          {errors.performance && <p className="mt-1 text-[13px] font-semibold text-ink">⚠︎ {errors.performance}</p>}
        </div>
        <ScaleField id="checkin-fatigue" label="Fatica delle sedute (1-10)" min={1} max={10} value={form.fatigue} error={errors.fatigue} onChange={set('fatigue')} />
        {askWaist && (
          <Field
            id="checkin-waist"
            label="Circonferenza vita"
            suffix="cm"
            inputMode="decimal"
            value={form.waist}
            error={errors.waist}
            hint="Si misura in questa settimana. Si salva anche nello storico delle misure."
            onChange={(event) => set('waist')(event.target.value)}
          />
        )}
        <div>
          <label htmlFor="checkin-note" className="block text-[13px] font-semibold text-ink-2">
            Note (partita, gambe, polso)
          </label>
          <textarea id="checkin-note" rows={3} maxLength={500} value={form.note} onChange={(event) => set('note')(event.target.value)} className={`${inputClass} py-3`} />
          {errors.note && <p className="mt-1 text-[13px] font-semibold text-ink">⚠︎ {errors.note}</p>}
        </div>
      </div>

      {actions.save.isError && <FormMessage kind="error">{errorMessage(actions.save.error)}</FormMessage>}
      <div className="mt-5 space-y-2">
        <button type="button" onClick={handleSave} disabled={actions.save.isPending} className={primaryButtonClass}>
          {actions.save.isPending ? 'Salvataggio…' : saved ? 'Aggiorna il check-in' : 'Salva il check-in'}
        </button>
        <button type="button" onClick={() => void handleShare()} className={secondaryButtonClass}>
          Condividi check-in
        </button>
      </div>
      {status && (
        <p role="status" className="mt-3 text-[13px] font-semibold text-green-dark">
          {status}
        </p>
      )}
      {manualText && (
        <div className="mt-3">
          <label htmlFor="checkin-manual" className="block text-[13px] font-semibold text-ink-2">
            Non riesco a copiarlo da solo: selezionalo e copialo
          </label>
          <textarea id="checkin-manual" readOnly rows={8} value={manualText} onFocus={(event) => event.target.select()} className={`${inputClass} py-3`} />
        </div>
      )}
    </Card>
  )
}

/** Elenco dei check-in già salvati, una riga per settimana. */
function SavedList({ program }: { program: CoachProgram }) {
  const checkins = useCoachCheckins(program.id)
  const list = checkins.data ?? []
  if (list.length === 0) return null
  return (
    <Card title="Check-in salvati" id="saved-title">
      <ul className="divide-y divide-line">
        {list.map(({ week, values }: { week: number; values: CheckinValues }) => (
          <li key={week} className="flex flex-wrap items-center gap-1.5 py-2">
            <span className="mr-1 text-[15px] font-extrabold text-green-dark">S{week}</span>
            {values.avgWeightKg !== null && <Chip>{formatNumber(values.avgWeightKg, 1)} kg</Chip>}
            {values.energy !== null && <Chip>energia {values.energy}/5</Chip>}
            {values.painLevel !== null && <Chip>dolore {values.painLevel}/10</Chip>}
            {values.performance !== null && <Chip>performance {PERFORMANCE_SYMBOL[values.performance]}</Chip>}
            {values.fatigue !== null && <Chip>fatica {values.fatigue}/10</Chip>}
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Video da mandare: ogni compito si spunta e resta spuntato (salvato nell'account). */
function VideosCard({ program, currentWeek }: { program: CoachProgram; currentWeek: number | null }) {
  const tasks = program.checkin.videoTasks
  const checks = useVideoChecks(program.id)
  const { toggleVideo } = useCheckinActions(program.id)
  const done = new Set(checks.data ?? [])
  const weeks = [...new Set(tasks.map((task) => task.week))].sort((a, b) => a - b)

  if (tasks.length === 0) {
    if (program.checkin.videos.length === 0) return null
    return (
      <Card title="Video da mandarmi" id="videos-title">
        <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
          {program.checkin.videos.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
    )
  }

  return (
    <Card title="Video da mandarmi" id="videos-title">
      {checks.isError && <ErrorState message={errorMessage(checks.error)} onRetry={() => void checks.refetch()} />}
      <div className="space-y-3">
        {weeks.map((week) => (
          <fieldset key={week}>
            <legend className="mb-1 flex items-center gap-2 text-[13px] font-bold text-ink-2">
              Settimana {week}
              {week === currentWeek && <Chip tone="green">Questa settimana</Chip>}
            </legend>
            <ul>
              {tasks
                .filter((task) => task.week === week)
                .map((task) => (
                  <li key={task.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
                      <input
                        type="checkbox"
                        checked={done.has(task.id)}
                        onChange={(event) => toggleVideo.mutate({ itemKey: task.id, done: event.target.checked })}
                        className="size-6 accent-green"
                      />
                      <span className={done.has(task.id) ? 'text-muted line-through' : ''}>{task.text}</span>
                    </label>
                  </li>
                ))}
            </ul>
          </fieldset>
        ))}
      </div>
      {toggleVideo.isError && <FormMessage kind="error">{errorMessage(toggleVideo.error)}</FormMessage>}
      {program.checkin.videoNote && (
        <div className="mt-3">
          <Callout>{program.checkin.videoNote}</Callout>
        </div>
      )}
    </Card>
  )
}
