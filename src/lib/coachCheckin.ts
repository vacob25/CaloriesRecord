import { CHECKIN_WEIGHT_MORNINGS, SLEEP_MAX_HOURS, WAIST_MAX_CM, WAIST_MIN_CM, WEIGHT_MAX_KG, WEIGHT_MIN_KG } from './constants'
import type { CoachProgram } from './coachProgram'
import { formatShortDate } from './dates'
import { formatNumber, parseDecimal, round } from './numbers'
import type { WeightLog } from './weight'

/**
 * Check-in settimanale della scheda del coach (pagina 7 del PDF, ADR-094): peso medio, energia, sonno, dolore, performance,
 * fatica delle sedute, note e (nelle settimane indicate dal file) la circonferenza vita. Funzioni pure.
 */

export type Performance = 'up' | 'same' | 'down'
export const PERFORMANCE_SYMBOL: Record<Performance, string> = { up: '↑', same: '=', down: '↓' }
export const PERFORMANCE_LABEL: Record<Performance, string> = { up: 'In salita', same: 'Uguale', down: 'In calo' }

export const PAIN_WHERE_MAX = 100
export const NOTE_MAX = 500

/** Valori salvati (tutti facoltativi: si può compilare un po' alla volta). */
export interface CheckinValues {
  avgWeightKg: number | null
  energy: number | null
  sleepHours: number | null
  sleepQuality: number | null
  painWhere: string
  painLevel: number | null
  performance: Performance | null
  fatigue: number | null
  note: string
}

/** Contenuto del modulo, come testo (i campi numerici arrivano da input). */
export interface CheckinForm {
  avgWeight: string
  energy: string
  sleepHours: string
  sleepQuality: string
  painWhere: string
  painLevel: string
  performance: string
  fatigue: string
  note: string
  waist: string
}

export const EMPTY_FORM: CheckinForm = {
  avgWeight: '',
  energy: '',
  sleepHours: '',
  sleepQuality: '',
  painWhere: '',
  painLevel: '',
  performance: '',
  fatigue: '',
  note: '',
  waist: '',
}

export type CheckinField = keyof CheckinForm

export type CheckinResult = { ok: true; values: CheckinValues; waistCm: number | null } | { ok: false; errors: Partial<Record<CheckinField, string>> }

const text = (value: number | null, decimals = 1) => (value === null ? '' : formatNumber(value, decimals))

/** Valori salvati → testo del modulo. */
export function formFromValues(values: CheckinValues | null, waistCm: number | null): CheckinForm {
  if (!values) return { ...EMPTY_FORM, waist: text(waistCm) }
  return {
    avgWeight: text(values.avgWeightKg),
    energy: values.energy === null ? '' : String(values.energy),
    sleepHours: text(values.sleepHours),
    sleepQuality: values.sleepQuality === null ? '' : String(values.sleepQuality),
    painWhere: values.painWhere,
    painLevel: values.painLevel === null ? '' : String(values.painLevel),
    performance: values.performance ?? '',
    fatigue: values.fatigue === null ? '' : String(values.fatigue),
    note: values.note,
    waist: text(waistCm),
  }
}

/** Media delle ultime `CHECKIN_WEIGHT_MORNINGS` pesate tra start e end (compresi), a 1 decimale; null se non ce ne sono. */
export function averageWeekWeight(
  logs: readonly WeightLog[],
  start: string,
  end: string,
  mornings = CHECKIN_WEIGHT_MORNINGS,
): { kg: number; count: number } | null {
  const inWeek = logs.filter((log) => log.date >= start && log.date <= end).sort((a, b) => a.date.localeCompare(b.date))
  const used = inWeek.slice(-mornings)
  if (used.length === 0) return null
  const total = used.reduce((sum, log) => sum + log.kg, 0)
  return { kg: round(total / used.length, 1), count: used.length }
}

function intIn(input: string, min: number, max: number, label: string): { value: number | null; error?: string } {
  if (input.trim() === '') return { value: null }
  const value = parseDecimal(input)
  if (value === null || !Number.isInteger(value) || value < min || value > max) return { value: null, error: `${label}: un numero intero da ${min} a ${max}.` }
  return { value }
}

function decimalIn(input: string, min: number, max: number, label: string, unit: string): { value: number | null; error?: string } {
  if (input.trim() === '') return { value: null }
  const value = parseDecimal(input)
  if (value === null || value < min || value > max) return { value: null, error: `${label}: un numero da ${formatNumber(min)} a ${formatNumber(max)} ${unit}.` }
  return { value: round(value, 1) }
}

/**
 * Controlla il modulo. Ogni campo è facoltativo, ma se scritto deve essere valido; un modulo del tutto vuoto non si salva.
 * `askWaist`: la vita si controlla solo nelle settimane in cui la scheda la chiede.
 */
export function validateCheckin(form: CheckinForm, askWaist: boolean): CheckinResult {
  const errors: Partial<Record<CheckinField, string>> = {}
  const weight = decimalIn(form.avgWeight, WEIGHT_MIN_KG, WEIGHT_MAX_KG, 'Peso medio', 'kg')
  const energy = intIn(form.energy, 1, 5, 'Energia')
  const sleepHours = decimalIn(form.sleepHours, 0, SLEEP_MAX_HOURS, 'Ore di sonno', 'ore')
  const sleepQuality = intIn(form.sleepQuality, 1, 5, 'Qualità del sonno')
  const painLevel = intIn(form.painLevel, 0, 10, 'Dolore')
  const fatigue = intIn(form.fatigue, 1, 10, 'Fatica')
  const waist = askWaist ? decimalIn(form.waist, WAIST_MIN_CM, WAIST_MAX_CM, 'Vita', 'cm') : { value: null }
  const fields: [CheckinField, { error?: string }][] = [
    ['avgWeight', weight],
    ['energy', energy],
    ['sleepHours', sleepHours],
    ['sleepQuality', sleepQuality],
    ['painLevel', painLevel],
    ['fatigue', fatigue],
    ['waist', waist],
  ]
  for (const [field, result] of fields) if (result.error) errors[field] = result.error

  const performance = form.performance === '' ? null : form.performance
  if (performance !== null && !(performance in PERFORMANCE_SYMBOL)) errors.performance = 'Scegli ↑, = o ↓.'
  const painWhere = form.painWhere.trim()
  if (painWhere.length > PAIN_WHERE_MAX) errors.painWhere = `Al massimo ${PAIN_WHERE_MAX} caratteri.`
  const note = form.note.trim()
  if (note.length > NOTE_MAX) errors.note = `Al massimo ${NOTE_MAX} caratteri.`
  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const values: CheckinValues = {
    avgWeightKg: weight.value,
    energy: energy.value,
    sleepHours: sleepHours.value,
    sleepQuality: sleepQuality.value,
    painWhere,
    painLevel: painLevel.value,
    performance: performance as Performance | null,
    fatigue: fatigue.value,
    note,
  }
  const empty =
    Object.values(values).every((value) => value === null || value === '') && waist.value === null
  if (empty) return { ok: false, errors: { avgWeight: 'Compila almeno un campo.' } }
  return { ok: true, values, waistCm: waist.value }
}

/**
 * Testo del check-in pronto per WhatsApp: una riga per dato, solo i campi compilati. Niente nome dell'atleta.
 * Usa le intestazioni della scheda del coach (pagina 7) in forma breve.
 */
export function formatCheckinText(
  program: Pick<CoachProgram, 'title' | 'weeks'>,
  weekNumber: number,
  values: CheckinValues,
  waistCm: number | null,
): string {
  const week = program.weeks.find((item) => item.number === weekNumber)
  const lines = [`Check-in S${weekNumber} · ${program.title}`]
  if (week) lines.push(`${formatShortDate(week.startDate)} – ${formatShortDate(week.endDate)}`)
  if (values.avgWeightKg !== null) lines.push(`Peso medio: ${formatNumber(values.avgWeightKg, 1)} kg`)
  if (waistCm !== null) lines.push(`Vita: ${formatNumber(waistCm, 1)} cm`)
  if (values.energy !== null) lines.push(`Energia: ${values.energy}/5`)
  if (values.sleepHours !== null || values.sleepQuality !== null) {
    const parts = [
      values.sleepHours !== null ? `${formatNumber(values.sleepHours, 1)} h` : null,
      values.sleepQuality !== null ? `qualità ${values.sleepQuality}/5` : null,
    ].filter((part): part is string => part !== null)
    lines.push(`Sonno: ${parts.join(' · ')}`)
  }
  if (values.painLevel !== null || values.painWhere !== '') {
    const level = values.painLevel !== null ? `${values.painLevel}/10` : ''
    const where = values.painWhere !== '' ? `(${values.painWhere})` : ''
    lines.push(`Dolore: ${[level, where].filter(Boolean).join(' ')}`)
  }
  if (values.performance !== null) lines.push(`Performance: ${PERFORMANCE_SYMBOL[values.performance]}`)
  if (values.fatigue !== null) lines.push(`Fatica sedute: ${values.fatigue}/10`)
  if (values.note !== '') lines.push(`Note: ${values.note}`)
  return lines.join('\n')
}

/** La settimana chiede la circonferenza vita? (elenco nel file della scheda) */
export function asksWaist(program: Pick<CoachProgram, 'checkin'>, weekNumber: number): boolean {
  return program.checkin.waistWeeks.includes(weekNumber)
}

/** Giorno a cui attribuire la misura: oggi se cade nella settimana, altrimenti il bordo più vicino (compilare il lunedì dopo). */
export function measurementDay(today: string, weekStart: string, weekEnd: string): string {
  if (today < weekStart) return weekStart
  if (today > weekEnd) return weekEnd
  return today
}
