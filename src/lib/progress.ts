import { REGIONS, buildBodyMap, regionOfKey, targetsOf, type RegionId } from './bodyMap'
import type { StoredCheckinLike } from './progressTypes'
import type { CoachProgram } from './coachProgram'
import { MAINTAIN_BAND_KG_WEEK } from './constants'
import { addDays, daysBetween } from './dates'
import { normalizeText } from './search'
import { movingAverage7, type WeightLog } from './weight'
import { sessionElapsedSeconds, type Session, type SessionExercise } from './workoutSession'
import { countsInStats, e1rm, isWorkSet } from './workoutStats'

// Sezione Progressi (Gym V2, ADR-101). Tutto puro: da allenamenti CONFERMATI, scheda, pesate e check-in a numeri, stati, segnali,
// report e CSV. Nessuna soglia di dominio nel codice: arrivano dalla scheda (`signals`, `blockTest`) o dal piano (doppia progressione).

// ── Serie storiche per esercizio ─────────────────────────────────────────────────────────────────────────────────────

/** Identità di un esercizio nel tempo: la libreria se c'è (stesso esercizio anche se rinominato), altrimenti il nome. */
export const exerciseId = (exercise: Pick<SessionExercise, 'catalogId' | 'userExerciseId' | 'name'>): string =>
  exercise.catalogId ? `c:${exercise.catalogId}` : exercise.userExerciseId ? `u:${exercise.userExerciseId}` : `n:${normalizeText(exercise.name)}`

export interface ExercisePoint {
  date: string
  sessionId: string
  weekIndex: number | null
  /** Il carico più alto delle serie di lavoro e le ripetizioni migliori fatte con quel carico. */
  topWeightKg: number | null
  repsAtTop: number | null
  e1rm: number | null
  volumeKg: number
  workSets: number
}

export interface ExerciseSeries {
  id: string
  name: string
  planExerciseId: string | null
  points: ExercisePoint[]
}

/** Una serie per esercizio, dal meno al più recente. Conta solo `completed`; esercizi saltati o senza serie di lavoro non fanno punto. */
export function exerciseSeries(sessions: readonly Session[]): ExerciseSeries[] {
  const map = new Map<string, ExerciseSeries>()
  const ordered = [...sessions].filter(countsInStats).sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const session of ordered) {
    const bySession = new Map<string, { name: string; planId: string | null; sets: SessionExercise['sets'] }>()
    for (const exercise of session.exercises) {
      if (exercise.status === 'skipped') continue
      const id = exerciseId(exercise)
      const entry = bySession.get(id) ?? { name: exercise.name, planId: exercise.planExerciseId, sets: [] }
      entry.sets = [...entry.sets, ...exercise.sets.filter(isWorkSet)]
      bySession.set(id, entry)
    }
    for (const [id, entry] of bySession) {
      if (entry.sets.length === 0) continue
      const weights = entry.sets.map((set) => set.weightKg).filter((value): value is number => value !== null && value > 0)
      const top = weights.length > 0 ? Math.max(...weights) : null
      const reps = entry.sets.filter((set) => top !== null && set.weightKg === top).map((set) => set.reps ?? 0)
      const estimates = entry.sets.map((set) => e1rm(set.weightKg, set.reps)).filter((value): value is number => value !== null)
      const point: ExercisePoint = {
        date: session.date,
        sessionId: session.id,
        weekIndex: session.weekIndex,
        topWeightKg: top,
        repsAtTop: reps.length > 0 ? Math.max(...reps) : null,
        e1rm: estimates.length > 0 ? Math.max(...estimates) : null,
        volumeKg: Math.round(entry.sets.reduce((sum, set) => sum + (set.weightKg ?? 0) * (set.reps ?? 0), 0)),
        workSets: entry.sets.length,
      }
      const series = map.get(id) ?? { id, name: entry.name, planExerciseId: entry.planId, points: [] }
      series.name = entry.name
      series.points.push(point)
      map.set(id, series)
    }
  }
  return [...map.values()]
}

/** "Una rip. o un kg in più": più carico, oppure stesso carico con più ripetizioni. Senza dati a confronto: false. */
export function improvedOver(previous: Pick<ExercisePoint, 'topWeightKg' | 'repsAtTop'>, current: Pick<ExercisePoint, 'topWeightKg' | 'repsAtTop'>): boolean {
  if (previous.topWeightKg === null || current.topWeightKg === null) return false
  if (current.topWeightKg > previous.topWeightKg) return true
  return current.topWeightKg === previous.topWeightKg && (current.repsAtTop ?? 0) > (previous.repsAtTop ?? 0)
}

/** Ripetizioni in calo per due sedute di fila allo stesso carico (regola "quando ridurre" della scheda). */
export function repsDropping(points: readonly ExercisePoint[]): boolean {
  if (points.length < 3) return false
  const [a, b, c] = points.slice(-3) as [ExercisePoint, ExercisePoint, ExercisePoint]
  if (a.topWeightKg === null || a.topWeightKg !== b.topWeightKg || b.topWeightKg !== c.topWeightKg) return false
  return (c.repsAtTop ?? 0) < (b.repsAtTop ?? 0) && (b.repsAtTop ?? 0) < (a.repsAtTop ?? 0)
}

export type ExerciseStatus = 'new' | 'growing' | 'steady' | 'falling'
export const STATUS_TEXT: Record<ExerciseStatus, string> = { new: 'Nuovo: serve un secondo allenamento', growing: 'In crescita', steady: 'Fermo', falling: 'In calo' }

export function exerciseStatus(points: readonly ExercisePoint[]): ExerciseStatus {
  if (points.length < 2) return 'new'
  if (repsDropping(points)) return 'falling'
  return improvedOver(points[points.length - 2]!, points[points.length - 1]!) ? 'growing' : 'steady'
}

/** Titolo che dice la conclusione ("Hack squat +10 kg in 3 settimane"); con una sola misura non si parla di andamento. */
export function exerciseHeadline(series: Pick<ExerciseSeries, 'name' | 'points'>): string {
  const { name, points } = series
  if (points.length < 2) return `${name}: una sola misura, ancora nessun andamento`
  const first = points[0]!
  const last = points[points.length - 1]!
  const days = (Date.parse(`${last.date}T12:00:00Z`) - Date.parse(`${first.date}T12:00:00Z`)) / 86_400_000
  const span = days < 7 ? 'nella stessa settimana' : `in ${Math.round(days / 7)} ${Math.round(days / 7) === 1 ? 'settimana' : 'settimane'}`
  if (first.topWeightKg !== null && last.topWeightKg !== null && last.topWeightKg !== first.topWeightKg) {
    const diff = Math.round((last.topWeightKg - first.topWeightKg) * 10) / 10
    return `${name} ${diff > 0 ? '+' : '−'}${Math.abs(diff).toString().replace('.', ',')} kg ${span}`
  }
  const repsDiff = (last.repsAtTop ?? 0) - (first.repsAtTop ?? 0)
  if (repsDiff !== 0) return `${name} ${repsDiff > 0 ? '+' : '−'}${Math.abs(repsDiff)} rip. a ${String(last.topWeightKg ?? '–').replace('.', ',')} kg ${span}`
  return `${name} invariato ${span}`
}

/** Record dell'esercizio: carico massimo, ripetizioni massime a quel carico, e1RM, volume per seduta. */
export function exerciseRecords(points: readonly ExercisePoint[]): { weightKg: number | null; e1rm: number | null; volumeKg: number | null } {
  const max = (values: (number | null)[]) => (values.filter((value): value is number => value !== null).sort((a, b) => b - a)[0] ?? null)
  return { weightKg: max(points.map((point) => point.topWeightKg)), e1rm: max(points.map((point) => point.e1rm)), volumeKg: max(points.map((point) => point.volumeKg)) }
}

// ── Doppia progressione settimanale ──────────────────────────────────────────────────────────────────────────────────

export interface WeekProgress {
  week: number
  /** ok = almeno un esercizio migliorato; miss = nessuno; baseline = prima settimana con dati; empty = nessun allenamento. */
  state: 'ok' | 'miss' | 'baseline' | 'empty'
  improved: string[]
}

/** "Ogni settimana almeno una ripetizione o un chilo in più in qualche esercizio", rispetto all'ultima volta che l'esercizio è stato fatto. */
export function weeklyProgression(series: readonly ExerciseSeries[], weeks: readonly { number: number; startDate: string; endDate: string }[], today: string): WeekProgress[] {
  const result: WeekProgress[] = []
  const lastBest = new Map<string, ExercisePoint>()
  let seenData = false
  for (const week of weeks) {
    if (week.startDate > today) break
    const improved: string[] = []
    let any = false
    const bests = new Map<string, ExercisePoint>()
    for (const item of series) {
      const inWeek = item.points.filter((point) => point.date >= week.startDate && point.date <= week.endDate)
      if (inWeek.length === 0) continue
      any = true
      const best = inWeek.reduce((a, b) => ((b.topWeightKg ?? 0) > (a.topWeightKg ?? 0) || ((b.topWeightKg ?? 0) === (a.topWeightKg ?? 0) && (b.repsAtTop ?? 0) > (a.repsAtTop ?? 0)) ? b : a))
      bests.set(item.id, best)
      const before = lastBest.get(item.id)
      if (before && improvedOver(before, best)) improved.push(item.name)
    }
    for (const [id, best] of bests) lastBest.set(id, best)
    result.push({ week: week.number, state: !any ? 'empty' : !seenData ? 'baseline' : improved.length > 0 ? 'ok' : 'miss', improved })
    if (any) seenData = true
  }
  return result
}

// ── Aderenza e slittamento del blocco ────────────────────────────────────────────────────────────────────────────────

export interface MissedSession {
  week: number
  sessionId: string
  title: string
  date: string
}

const isoWeekdayOf = (day: string): number => ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1

/** Sedute previste fino a ieri (oggi conta solo se già fatta), quelle fatte (stessa seduta e settimana del piano) e quelle perse. */
export function adherence(program: CoachProgram, sessions: readonly Session[], today: string): { planned: number; done: number; missed: MissedSession[] } {
  const completed = sessions.filter((session) => countsInStats(session) && session.planKey === program.id)
  const lastShift = program.shifts.reduce((latest, shift) => (shift.on > latest ? shift.on : latest), '')
  let planned = 0
  let done = 0
  const missed: MissedSession[] = []
  for (const week of program.weeks) {
    if (week.startDate > today) break
    const dates = daysBetween(week.startDate, week.endDate)
    for (const session of program.sessions) {
      const date = dates.find((day) => isoWeekdayOf(day) === session.weekday)
      if (!date || date > today) continue
      const wasDone = completed.some((item) => item.planSessionId === session.id && item.weekIndex === week.number)
      if (date === today && !wasDone) continue
      planned += 1
      if (wasDone) done += 1
      else if (date > lastShift) missed.push({ week: week.number, sessionId: session.id, title: session.title, date })
    }
  }
  return { planned, done, missed }
}

/**
 * "Sposta il blocco": la settimana `week` finisce `days` giorni dopo e le successive scorrono di altrettanto; la fine del blocco
 * segue. Si ricorda lo slittamento in `shifts` (le sedute saltate fino a `on` non risultano più perse). Non tocca le settimane già passate.
 */
export function shiftBlock(program: CoachProgram, week: number, days: number, on: string): CoachProgram {
  const weeks = program.weeks.map((item) => (item.number === week ? { ...item, endDate: addDays(item.endDate, days) } : item.number > week ? { ...item, startDate: addDays(item.startDate, days), endDate: addDays(item.endDate, days) } : item))
  return { ...program, weeks, endDate: weeks.length > 0 ? weeks[weeks.length - 1]!.endDate : program.endDate, shifts: [...program.shifts, { week, days, on }] }
}

/** "~77'" / "Circa 69-77 minuti" → 77 (il primo numero se non c'è altro). */
export function parseMinutes(text: string): number | null {
  const numbers = [...text.matchAll(/\d+/g)].map((match) => Number(match[0]))
  return numbers.length === 0 ? null : Math.max(...numbers)
}

/** Durata media reale (minuti) per seduta del piano, dagli allenamenti confermati. */
export function averageMinutesBySession(sessions: readonly Session[]): Map<string, { minutes: number; count: number }> {
  const sums = new Map<string, { total: number; count: number }>()
  for (const session of sessions) {
    if (!countsInStats(session) || !session.planSessionId || !session.endedAt) continue
    const entry = sums.get(session.planSessionId) ?? { total: 0, count: 0 }
    entry.total += sessionElapsedSeconds(session, session.endedAt) / 60
    entry.count += 1
    sums.set(session.planSessionId, entry)
  }
  return new Map([...sums].map(([key, value]) => [key, { minutes: Math.round(value.total / value.count), count: value.count }]))
}

// ── Test di fine blocco ──────────────────────────────────────────────────────────────────────────────────────────────

export interface BlockTestRow {
  exerciseId: string
  name: string
  from: { weightKg: number | null; reps: number | null } | null
  to: { weightKg: number | null; reps: number | null } | null
}

/** Confronto tra la settimana iniziale e quella finale del test per gli esercizi indicati nella scheda. */
export function blockTest(program: CoachProgram, sessions: readonly Session[]): BlockTestRow[] {
  if (!program.blockTest) return []
  const { exerciseIds, fromWeek, toWeek } = program.blockTest
  const series = exerciseSeries(sessions.filter((session) => session.planKey === program.id))
  const names = new Map(program.sessions.flatMap((session) => session.exercises.map((exercise) => [exercise.id, exercise.name] as const)))
  return exerciseIds.map((id) => {
    const mine = series.filter((item) => item.planExerciseId === id).flatMap((item) => item.points)
    const pick = (week: number) => {
      const points = mine.filter((point) => point.weekIndex === week)
      const best = points.sort((a, b) => (b.topWeightKg ?? 0) - (a.topWeightKg ?? 0) || (b.repsAtTop ?? 0) - (a.repsAtTop ?? 0))[0]
      return best ? { weightKg: best.topWeightKg, reps: best.repsAtTop } : null
    }
    return { exerciseId: id, name: names.get(id) ?? id, from: pick(fromWeek), to: pick(toWeek) }
  })
}

// ── Bilanciamento ────────────────────────────────────────────────────────────────────────────────────────────────────

const PUSH: readonly RegionId[] = ['chest', 'delt_front', 'delt_side', 'triceps']
const PULL: readonly RegionId[] = ['back', 'delt_rear', 'biceps']

/** Serie di spinta e di tirata nel periodo e il rapporto (spinta ÷ tirata); null senza tirata. */
export function pushPull(sessions: readonly Session[], range: { from: string; to: string }): { push: number; pull: number; ratio: number | null } {
  const data = buildBodyMap(sessions, range, new Map(), 1)
  const sum = (ids: readonly RegionId[]) => ids.reduce((total, id) => total + data.regions[id].sets, 0)
  const push = sum(PUSH)
  const pull = sum(PULL)
  return { push, pull, ratio: pull === 0 ? null : Math.round((push / pull) * 100) / 100 }
}

/** Giorni dall'ultimo allenamento per ogni muscolo con dati (nel periodo dato). */
export function daysSinceByMuscle(sessions: readonly Session[], range: { from: string; to: string }, today: string): { id: RegionId; label: string; days: number | null }[] {
  const data = buildBodyMap(sessions, range, new Map(), 1)
  return REGIONS.map((region) => {
    const last = data.regions[region.id].lastDate
    return { id: region.id, label: region.label, days: last === null ? null : Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${last}T12:00:00Z`)) / 86_400_000) }
  })
}

// ── Segnali ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Signal {
  id: string
  title: string
  detail: string
}

/** Peso medio (media mobile a 7 giorni) fermo da 2 settimane: variazione sotto la banda di mantenimento (MAINTAIN_BAND_KG_WEEK) a settimana. */
export function weightStalled(logs: readonly WeightLog[], today: string): { stalled: boolean; changeKgPerWeek: number } | null {
  const now = movingAverage7(logs, today)
  const before = movingAverage7(logs, addDays(today, -14))
  if (now === null || before === null) return null
  const perWeek = (now - before) / 2
  return { stalled: Math.abs(perWeek) < MAINTAIN_BAND_KG_WEEK, changeKgPerWeek: Math.round(perWeek * 100) / 100 }
}

export interface SignalInput {
  program: CoachProgram
  series: readonly ExerciseSeries[]
  weights: readonly WeightLog[]
  checkins: readonly StoredCheckinLike[]
  missed: readonly MissedSession[]
  sessions: readonly Session[]
  today: string
}

/** Gli avvisi del piano ("quando ridurre", "quando scrivermi"). Le soglie vengono dalla scheda; senza soglia l'avviso non compare. */
export function buildSignals({ program, series, weights, checkins, missed, sessions, today }: SignalInput): Signal[] {
  const signals: Signal[] = []
  const stall = weightStalled(weights, today)
  if (stall?.stalled) signals.push({ id: 'weight', title: 'Peso medio fermo da 2 settimane', detail: `Variazione di ${String(stall.changeKgPerWeek).replace('.', ',')} kg a settimana.` })
  for (const item of series) {
    if (repsDropping(item.points)) signals.push({ id: `drop-${item.id}`, title: `${item.name}: ripetizioni in calo`, detail: 'Due sedute di fila in calo allo stesso carico: la scheda dice di togliere una serie e aggiungere 1 al RIR.' })
  }
  const latest = [...checkins].sort((a, b) => b.week - a.week)[0]
  const { sleepLowHours, fatigueHigh } = program.signals
  if (latest) {
    if (sleepLowHours !== undefined && latest.values.sleepHours !== null && latest.values.sleepHours < sleepLowHours) signals.push({ id: 'sleep', title: 'Sonno basso', detail: `${String(latest.values.sleepHours).replace('.', ',')} ore nel check-in della settimana ${latest.week} (soglia della scheda: ${sleepLowHours}).` })
    if (fatigueHigh !== undefined && latest.values.fatigue !== null && latest.values.fatigue >= fatigueHigh) signals.push({ id: 'fatigue', title: 'Fatica alta', detail: `${latest.values.fatigue}/10 nel check-in della settimana ${latest.week} (soglia della scheda: ${fatigueHigh}).` })
  }
  if (missed.length > 1) signals.push({ id: 'missed', title: `${missed.length} sedute saltate`, detail: missed.map((item) => `S${item.week} ${item.title}`).join(', ') })
  const pain = new Set<string>()
  for (const session of sessions) {
    if (!countsInStats(session)) continue
    for (const exercise of session.exercises) if (exercise.sets.some((set) => set.pain)) pain.add(`${exercise.name} (${session.date})`)
  }
  if (pain.size > 0) signals.push({ id: 'pain', title: 'Dolore segnalato nelle serie', detail: [...pain].slice(-4).join(', ') })
  return signals
}

/** Il testo da mandare al coach: solo i segnali, senza nome né dati personali oltre ai numeri dell'allenamento. */
export function coachMessage(signals: readonly Signal[], week: number | null): string {
  const lines = signals.map((signal) => `- ${signal.title}. ${signal.detail}`)
  return [`Ciao coach, aggiornamento${week ? ` settimana ${week}` : ''}:`, ...lines].join('\n')
}

// ── Report settimanale ────────────────────────────────────────────────────────────────────────────────────────────────

export interface ReportInput {
  program: CoachProgram
  week: { number: number; startDate: string; endDate: string }
  sessions: readonly Session[]
  progress: WeekProgress | null
  signals: readonly Signal[]
  today: string
}

/** Report condivisibile della settimana: sedute, serie per muscolo contro target, progressione, segnali. */
export function weeklyReport({ program, week, sessions, progress, signals, today }: ReportInput): string {
  const range = { from: week.startDate, to: week.endDate }
  const mine = sessions.filter((session) => countsInStats(session) && session.date >= range.from && session.date <= range.to)
  const adh = adherence(program, sessions, today)
  const data = buildBodyMap(sessions, range, targetsOf(program), 1)
  const lines = [`${program.title} · settimana ${week.number} di ${program.weeksCount}`, `Sedute fatte: ${mine.length}`, `Aderenza del blocco: ${adh.done}/${adh.planned}`, '', 'Serie dirette (fatte/target):']
  for (const target of program.weeklyTargets) {
    const region = regionOfKey(target.muscle)
    const sets = region ? data.regions[region].sets : target.muscle === 'salti' ? data.jumps.sets : 0
    lines.push(`- ${target.label}: ${sets}/${target.sets}`)
  }
  if (progress) lines.push('', progress.state === 'ok' ? `Progressione: migliorati ${progress.improved.join(', ')}.` : progress.state === 'miss' ? 'Progressione: nessun esercizio con una rip. o un kg in più.' : 'Progressione: settimana di riferimento.')
  if (signals.length > 0) lines.push('', 'Segnali:', ...signals.map((signal) => `- ${signal.title}`))
  return lines.join('\n')
}

// ── Esportazione CSV ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Un campo CSV: virgolette raddoppiate e, se inizia con = + - @ (formule di Excel), un apostrofo davanti. */
export function csvField(value: string | number | boolean | null): string {
  if (value === null) return ''
  let text = String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Tutte le serie degli allenamenti confermati, una riga per serie. */
export function sessionsToCsv(sessions: readonly Session[]): string {
  const header = ['data', 'allenamento', 'esercizio', 'serie', 'tipo', 'kg', 'ripetizioni', 'rir', 'dolore', 'nota']
  const rows: string[] = [header.join(',')]
  for (const session of [...sessions].filter(countsInStats).sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    for (const exercise of session.exercises) {
      for (const set of exercise.sets) {
        if (!set.done) continue
        rows.push([session.date, session.dayName ?? session.planName ?? '', exercise.name, set.number, set.kind, set.weightKg, set.reps, set.rir, set.pain ? 'sì' : '', set.note].map(csvField).join(','))
      }
    }
  }
  return `${rows.join('\n')}\n`
}
