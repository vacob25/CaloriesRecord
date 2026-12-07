import { z } from 'zod'

import { addDays } from './dates'
import { normalizeText } from './search'

/**
 * Scheda del coach (ADR-093): un blocco di allenamento importato da un file JSON, mostrato in Palestra.
 * Il contenuto (nomi, testi, numeri) arriva SOLO dal file importato: il repo è pubblico e la scheda vera è un dato personale,
 * quindi qui ci sono solo la forma dei dati e i calcoli. Nessun numero di dominio è scritto nel codice: anche le regole dello
 * scarico (quante serie diventano quante) stanno nel file.
 */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data nel formato AAAA-MM-GG')
const text = z.string().trim().min(1)
const shortText = z.string().trim().min(1).max(200)
const key = z.string().regex(/^[a-z0-9_-]{1,40}$/, 'chiave in minuscolo senza spazi')

const titledText = z.object({ title: shortText, text })
const muscleSets = z.object({ muscle: key, sets: z.number().int().min(0).max(100) })

const variantSchema = z.object({
  /** Settimane (1 = S1) in cui vale la variante. */
  weeks: z.array(z.number().int().min(1).max(52)).min(1),
  name: shortText.optional(),
  sets: z.number().int().min(1).max(20).optional(),
  reps: shortText.optional(),
})

const exerciseSchema = z.object({
  id: key,
  /** Come scritto nella scheda: "1", "7a", "7b". */
  order: z.string().regex(/^\d{1,2}[a-z]?$/),
  name: shortText,
  alternative: shortText.optional(),
  /** Indicazioni sotto il nome, es. "Pausa 1\" in alto", "Discesa lenta 3\"". */
  modifiers: z.array(shortText).default([]),
  sets: z.number().int().min(1).max(20),
  reps: shortText,
  /** RIR esattamente come nella scheda: "3", "2-3", "3 → 2", "—". */
  rir: shortText,
  rest: shortText,
  tempo: shortText,
  notes: text,
  why: text,
  /** Lettera della superserie (A, B, …): stessa lettera = si fanno di fila. */
  superset: z.string().regex(/^[A-Z]$/).optional(),
  /** main = esercizio principale, isolation = isolamento, jump = salti (nessun RIR). */
  kind: z.enum(['main', 'isolation', 'jump']),
  /** Muscolo a cui vanno le serie dirette dell'esercizio (chiave di weeklyTargets). */
  muscle: key,
  variants: z.array(variantSchema).default([]),
})

const sessionSchema = z.object({
  id: key,
  /** 1 = lunedì … 7 = domenica. */
  weekday: z.number().int().min(1).max(7),
  dayLabel: shortText,
  title: shortText,
  duration: shortText,
  warmup: text,
  cooldown: text,
  /** Volume della seduta come scritto nella scheda (si confronta con quello calcolato dagli esercizi). */
  volume: z.array(muscleSets).min(1),
  exercises: z.array(exerciseSchema).min(1),
})

const weekSchema = z.object({
  number: z.number().int().min(1).max(52),
  startDate: day,
  endDate: day,
  rirMain: shortText,
  rirIsolation: shortText,
  jumps: shortText,
  changes: text,
  deload: z.boolean().default(false),
})

const deloadRuleSchema = z.object({
  /** Serie scritte nella scheda (es. [3, 4]) → serie nella settimana di scarico (es. 2). */
  fromSets: z.array(z.number().int().min(1).max(20)).min(1),
  toSets: z.number().int().min(1).max(20),
})

export const coachProgramSchema = z
  .object({
    format: z.literal(1),
    id: key,
    kicker: shortText,
    title: shortText,
    coach: shortText,
    athlete: shortText,
    startDate: day,
    endDate: day,
    weeksCount: z.number().int().min(1).max(52),
    goalBlock: text,
    goalPath: text,
    level: text,
    frequency: text,
    sessionDuration: text,
    split: text,
    weekSchedule: z
      .array(z.object({ day: shortText, tag: shortText, title: shortText, duration: shortText.optional(), gym: z.boolean() }))
      .length(7),
    weeklyTargets: z.array(z.object({ muscle: key, label: shortText, sets: z.number().int().min(0).max(100) })).min(1),
    generalNotes: z.array(titledText).min(1),
    weeks: z.array(weekSchema).min(1),
    legend: z.object({ main: text, isolation: text }),
    glossary: z.array(z.object({ term: shortText, text, tone: z.enum(['info', 'warning']).default('info') })).min(1),
    sessions: z.array(sessionSchema).min(1),
    deloadRules: z.array(deloadRuleSchema).default([]),
    progression: z.object({
      quadrants: z.array(z.object({ title: shortText, items: z.array(text).min(1) })).min(1),
      special: z.array(z.object({ situation: shortText, action: text })).default([]),
      doubleProgression: titledText,
    }),
    safety: z.object({ stop: text }),
    /**
     * Regole che cambiano la seduta in base a come stai (es. dopo una partita molto dura): dal file, mai dal codice (ADR-098).
     * `rirDelta` sposta il RIR (+1 = più lontano dal cedimento), `sets` fissa le serie, `holdLoads` = stessi carichi e nessun record.
     */
    matchRules: z
      .array(
        z.object({
          id: key,
          label: shortText,
          question: shortText,
          sessionId: key,
          hardLabel: shortText,
          adjustments: z.array(z.object({ exerciseId: key, rirDelta: z.number().int().min(-3).max(3).optional(), sets: z.number().int().min(1).max(20).optional() })).min(1),
          holdLoads: z.boolean().default(true),
        }),
      )
      .default([]),
    /** Test di fine blocco (ADR-101): esercizi da confrontare tra la settimana `fromWeek` e `toWeek`. Dal file, non dal codice. */
    blockTest: z.object({ exerciseIds: z.array(key).min(1), fromWeek: z.number().int().min(1).max(52), toWeek: z.number().int().min(1).max(52) }).optional(),
    /** Soglie dei segnali (ADR-101); ognuna è facoltativa: senza, il segnale non compare. Le soglie non stanno nel codice. */
    signals: z.object({ sleepLowHours: z.number().min(0).max(24).optional(), fatigueHigh: z.number().int().min(1).max(10).optional() }).default({}),
    /** Slittamenti del blocco (pulsante "Sposta il blocco"): le sedute saltate fino a `on` non contano più come perse. */
    shifts: z.array(z.object({ week: z.number().int().min(1).max(52), days: z.number().int().min(1).max(60), on: day })).default([]),
    checkin: z.object({
      intro: text,
      columns: z.array(shortText).min(1),
      everyWeek: z.array(text).default([]),
      videos: z.array(text).default([]),
      /** Settimane in cui si misura la circonferenza vita (es. [2, 4, 6]): il numero sta nel file, non nel codice. */
      waistWeeks: z.array(z.number().int().min(1).max(52)).default([]),
      /** Video da mandare come compiti spuntabili, ognuno legato alla sua settimana. Senza, si mostra l'elenco `videos`. */
      videoTasks: z.array(z.object({ id: key, week: z.number().int().min(1).max(52), text: shortText })).default([]),
      /** Indicazioni di ripresa valide per tutti i video (inquadratura, telefono, serie intera). */
      videoNote: text.optional(),
    }),
  })
  .superRefine((program, ctx) => {
    const muscles = new Set(program.weeklyTargets.map((target) => target.muscle))
    const ids = new Set<string>()
    program.weeks.forEach((week, index) => {
      if (week.number !== index + 1) ctx.addIssue({ code: 'custom', message: `la settimana ${index + 1} ha numero ${week.number}`, path: ['weeks', index] })
      if (week.endDate < week.startDate) ctx.addIssue({ code: 'custom', message: `S${week.number}: fine prima dell'inizio`, path: ['weeks', index] })
    })
    if (program.weeks.length !== program.weeksCount) ctx.addIssue({ code: 'custom', message: `${program.weeks.length} settimane su ${program.weeksCount}`, path: ['weeks'] })
    const taskIds = new Set<string>()
    program.checkin.videoTasks.forEach((task, index) => {
      if (taskIds.has(task.id)) ctx.addIssue({ code: 'custom', message: `video con id ripetuto "${task.id}"`, path: ['checkin', 'videoTasks', index] })
      taskIds.add(task.id)
      if (task.week > program.weeksCount) ctx.addIssue({ code: 'custom', message: `video "${task.id}" in una settimana fuori dal blocco`, path: ['checkin', 'videoTasks', index] })
    })
    if (program.checkin.waistWeeks.some((week) => week > program.weeksCount)) ctx.addIssue({ code: 'custom', message: 'settimana della vita fuori dal blocco', path: ['checkin', 'waistWeeks'] })
    if (program.endDate < program.startDate) ctx.addIssue({ code: 'custom', message: 'fine del blocco prima dell’inizio', path: ['endDate'] })
    if (program.blockTest) {
      const all = new Set(program.sessions.flatMap((session) => session.exercises.map((exercise) => exercise.id)))
      for (const id of program.blockTest.exerciseIds) if (!all.has(id)) ctx.addIssue({ code: 'custom', message: `test di fine blocco: esercizio "${id}" inesistente`, path: ['blockTest'] })
      if (program.blockTest.toWeek > program.weeksCount || program.blockTest.fromWeek > program.blockTest.toWeek) ctx.addIssue({ code: 'custom', message: 'test di fine blocco: settimane incoerenti', path: ['blockTest'] })
    }
    program.matchRules.forEach((rule, index) => {
      const session = program.sessions.find((item) => item.id === rule.sessionId)
      if (!session) ctx.addIssue({ code: 'custom', message: `regola "${rule.id}": seduta "${rule.sessionId}" inesistente`, path: ['matchRules', index] })
      for (const adjustment of rule.adjustments) {
        if (session && !session.exercises.some((exercise) => exercise.id === adjustment.exerciseId)) ctx.addIssue({ code: 'custom', message: `regola "${rule.id}": esercizio "${adjustment.exerciseId}" non è nella seduta`, path: ['matchRules', index] })
      }
    })
    program.sessions.forEach((session, s) => {
      for (const item of session.volume) {
        if (!muscles.has(item.muscle)) ctx.addIssue({ code: 'custom', message: `muscolo sconosciuto "${item.muscle}"`, path: ['sessions', s, 'volume'] })
      }
      session.exercises.forEach((exercise, e) => {
        const path = ['sessions', s, 'exercises', e]
        if (ids.has(exercise.id)) ctx.addIssue({ code: 'custom', message: `id ripetuto "${exercise.id}"`, path })
        ids.add(exercise.id)
        if (!muscles.has(exercise.muscle)) ctx.addIssue({ code: 'custom', message: `muscolo sconosciuto "${exercise.muscle}"`, path })
        const letter = /[a-z]$/.test(exercise.order)
        if (letter !== Boolean(exercise.superset)) ctx.addIssue({ code: 'custom', message: `${exercise.order}: lettera e superserie non coincidono`, path })
      })
    })
  })

export type CoachProgram = z.infer<typeof coachProgramSchema>
export type CoachSession = CoachProgram['sessions'][number]
export type CoachExercise = CoachSession['exercises'][number]
export type CoachWeek = CoachProgram['weeks'][number]

export type ParseResult = { ok: true; program: CoachProgram } | { ok: false; errors: string[] }

/** Legge il testo di un file importato: JSON valido e forma giusta, altrimenti gli errori in italiano (al massimo 8). */
export function parseCoachProgram(raw: string): ParseResult {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return { ok: false, errors: ['Il file non è un JSON valido.'] }
  }
  const result = coachProgramSchema.safeParse(json)
  if (result.success) return { ok: true, program: result.data }
  return {
    ok: false,
    errors: result.error.issues.slice(0, 8).map((issue) => `${issue.path.length ? `${issue.path.join('.')}: ` : ''}${issue.message}`),
  }
}

// ─── Settimane e date ─────────────────────────────────────────────────────

/** Settimana che contiene il giorno (null prima e dopo il blocco). */
export function weekOn(program: CoachProgram, today: string): CoachWeek | null {
  return program.weeks.find((week) => week.startDate <= today && today <= week.endDate) ?? null
}

/** Settimana da mostrare di partenza: quella di oggi, la prima prima del blocco, l'ultima dopo. */
export function defaultWeekNumber(program: CoachProgram, today: string): number {
  const current = weekOn(program, today)
  if (current) return current.number
  const first = program.weeks[0]
  if (!first || today < first.startDate) return 1
  return program.weeks.length
}

export type BlockStatus = 'before' | 'running' | 'after'

export interface BlockProgress {
  status: BlockStatus
  /** Giorni passati dall'inizio, oggi compreso (0 prima del blocco). */
  dayNumber: number
  totalDays: number
  /** 0-1. */
  fraction: number
}

/** Avanzamento del blocco per giorni di calendario (oggi conta come giorno in corso). */
export function blockProgress(program: CoachProgram, today: string): BlockProgress {
  const totalDays = countDays(program.startDate, program.endDate)
  if (today < program.startDate) return { status: 'before', dayNumber: 0, totalDays, fraction: 0 }
  if (today > program.endDate) return { status: 'after', dayNumber: totalDays, totalDays, fraction: 1 }
  const dayNumber = countDays(program.startDate, today)
  return { status: 'running', dayNumber, totalDays, fraction: dayNumber / totalDays }
}

/** Giorni da start a end compresi, contati sulle stringhe locali (nessun fuso coinvolto). */
function countDays(start: string, end: string): number {
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)
  return Math.round(ms / 86_400_000) + 1
}

/** 1 = lunedì … 7 = domenica, per un giorno 'YYYY-MM-DD'. */
export function isoWeekday(dayString: string): number {
  const weekday = new Date(`${dayString}T12:00:00Z`).getUTCDay()
  return weekday === 0 ? 7 : weekday
}

export interface NextWorkout {
  session: CoachSession
  date: string
  week: CoachWeek
}

/** Prossima seduta da oggi (compreso) dentro il blocco; null se il blocco è finito. */
export function nextWorkout(program: CoachProgram, today: string): NextWorkout | null {
  let dayString = today < program.startDate ? program.startDate : today
  while (dayString <= program.endDate) {
    const weekday = isoWeekday(dayString)
    const session = program.sessions.find((item) => item.weekday === weekday)
    const week = weekOn(program, dayString)
    if (session && week) return { session, date: dayString, week }
    dayString = addDays(dayString, 1)
  }
  return null
}

// ─── Esercizio nella settimana scelta ─────────────────────────────────────

export interface EffectiveExercise {
  exercise: CoachExercise
  name: string
  /** Serie scritte nella scheda (prima dello scarico e delle varianti). */
  baseSets: number
  sets: number
  reps: string
  /** RIR come nella scheda. */
  rir: string
  /** RIR della settimana dalla tabella delle settimane (principali o isolamento); null per i salti. */
  weekRir: string | null
  /** true se le serie arrivano dalla regola dello scarico. */
  deloaded: boolean
  /** true se nome o serie arrivano da una variante della settimana. */
  fromVariant: boolean
}

/**
 * Valori dell'esercizio nella settimana scelta, senza duplicare i dati:
 * 1. una variante per quella settimana sostituisce nome, serie o ripetizioni (es. salto → box jump);
 * 2. nella settimana di scarico, se la variante non fissa le serie, si applicano le regole dello scarico del file;
 * 3. tutto il resto è quello scritto nella scheda.
 */
export function effectiveExercise(program: CoachProgram, exercise: CoachExercise, weekNumber: number): EffectiveExercise {
  const week = program.weeks.find((item) => item.number === weekNumber) ?? null
  const variant = exercise.variants.find((item) => item.weeks.includes(weekNumber))
  let sets = variant?.sets ?? exercise.sets
  let deloaded = false
  if (week?.deload && variant?.sets === undefined) {
    const rule = program.deloadRules.find((item) => item.fromSets.includes(exercise.sets))
    if (rule) {
      sets = rule.toSets
      deloaded = true
    }
  }
  return {
    exercise,
    name: variant?.name ?? exercise.name,
    baseSets: exercise.sets,
    sets,
    reps: variant?.reps ?? exercise.reps,
    rir: exercise.rir,
    weekRir: week === null || exercise.kind === 'jump' ? null : exercise.kind === 'main' ? week.rirMain : week.rirIsolation,
    deloaded,
    fromVariant: Boolean(variant && (variant.name || variant.sets !== undefined || variant.reps)),
  }
}

/** Esercizi della seduta raggruppati: un esercizio da solo o la sua superserie (7a + 7b), nell'ordine della scheda. */
export function groupBySuperset<T extends { exercise: CoachExercise }>(items: readonly T[]): T[][] {
  const groups: T[][] = []
  for (const item of items) {
    const last = groups.at(-1)
    const letter = item.exercise.superset
    if (letter && last && last[0]?.exercise.superset === letter) last.push(item)
    else groups.push([item])
  }
  return groups
}

// ─── Volume ───────────────────────────────────────────────────────────────

export type MuscleTotals = Record<string, number>

/** Serie dirette per muscolo di una seduta, nella settimana scelta (senza settimana = come scritte nella scheda). */
export function sessionVolume(program: CoachProgram, session: CoachSession, weekNumber?: number): MuscleTotals {
  const totals: MuscleTotals = {}
  for (const exercise of session.exercises) {
    const sets = weekNumber === undefined ? exercise.sets : effectiveExercise(program, exercise, weekNumber).sets
    totals[exercise.muscle] = (totals[exercise.muscle] ?? 0) + sets
  }
  return totals
}

/** Serie dirette per muscolo nella settimana, sommando le sedute. */
export function weeklyVolume(program: CoachProgram, weekNumber?: number): MuscleTotals {
  const totals: MuscleTotals = {}
  for (const session of program.sessions) {
    for (const [muscle, sets] of Object.entries(sessionVolume(program, session, weekNumber))) totals[muscle] = (totals[muscle] ?? 0) + sets
  }
  return totals
}

export interface VolumeMismatch {
  where: string
  muscle: string
  declared: number
  computed: number
}

/** Dove il volume scritto nella scheda (sedute e settimana) non coincide con la somma degli esercizi. Vuoto = tutto torna. */
export function volumeMismatches(program: CoachProgram): VolumeMismatch[] {
  const mismatches: VolumeMismatch[] = []
  const compare = (where: string, declared: { muscle: string; sets: number }[], computed: MuscleTotals) => {
    const muscles = new Set([...declared.map((item) => item.muscle), ...Object.keys(computed)])
    for (const muscle of muscles) {
      const want = declared.find((item) => item.muscle === muscle)?.sets ?? 0
      const got = computed[muscle] ?? 0
      if (want !== got) mismatches.push({ where, muscle, declared: want, computed: got })
    }
  }
  for (const session of program.sessions) compare(session.dayLabel, session.volume, sessionVolume(program, session))
  compare('settimana', program.weeklyTargets, weeklyVolume(program))
  return mismatches
}

// ─── Ricerca ──────────────────────────────────────────────────────────────

export interface SearchHit {
  kind: 'exercise' | 'guide'
  /** Dove si trova, es. "Lunedì · 2" o "Guida · Quando aumentare". */
  where: string
  title: string
  snippet: string
  sessionId?: string
  exerciseId?: string
}

/** Cerca in esercizi (nome, alternativa, indicazioni, note, perché, varianti) e nei testi della guida. Ogni parola deve comparire. */
export function searchProgram(program: CoachProgram, query: string): SearchHit[] {
  const words = normalizeText(query).split(' ').filter(Boolean)
  if (words.length === 0) return []
  const matches = (...parts: (string | undefined)[]) => {
    const haystack = normalizeText(parts.filter(Boolean).join(' '))
    return words.every((word) => haystack.includes(word))
  }
  const snippetOf = (...parts: (string | undefined)[]) => {
    const first = words[0] ?? ''
    return parts.find((part) => part && normalizeText(part).includes(first)) ?? parts.find(Boolean) ?? ''
  }
  const hits: SearchHit[] = []
  for (const session of program.sessions) {
    for (const exercise of session.exercises) {
      const variantNames = exercise.variants.map((variant) => variant.name)
      const parts = [exercise.name, exercise.alternative, ...exercise.modifiers, ...variantNames, exercise.notes, exercise.why]
      if (matches(...parts)) {
        hits.push({
          kind: 'exercise',
          where: `${session.dayLabel} · ${exercise.order}`,
          title: exercise.name,
          snippet: snippetOf(exercise.notes, exercise.why, exercise.alternative, ...exercise.modifiers, ...variantNames, exercise.name),
          sessionId: session.id,
          exerciseId: exercise.id,
        })
      }
    }
    if (matches(session.warmup)) hits.push({ kind: 'guide', where: session.dayLabel, title: 'Riscaldamento', snippet: session.warmup, sessionId: session.id })
    if (matches(session.cooldown)) hits.push({ kind: 'guide', where: session.dayLabel, title: 'Defaticamento', snippet: session.cooldown, sessionId: session.id })
  }
  const guide: { where: string; title: string; text: string }[] = [
    ...program.generalNotes.map((note) => ({ where: 'Panoramica', title: note.title, text: note.text })),
    ...program.weeks.map((week) => ({ where: 'Settimane', title: `S${week.number}`, text: week.changes })),
    ...program.glossary.map((item) => ({ where: 'Guida', title: item.term, text: item.text })),
    ...program.progression.quadrants.flatMap((quadrant) => quadrant.items.map((item) => ({ where: 'Guida', title: quadrant.title, text: item }))),
    ...program.progression.special.map((item) => ({ where: 'Guida · Situazioni particolari', title: item.situation, text: item.action })),
    { where: 'Guida', title: program.progression.doubleProgression.title, text: program.progression.doubleProgression.text },
    { where: 'Guida · Sicurezza', title: 'STOP', text: program.safety.stop },
    ...program.checkin.everyWeek.map((item) => ({ where: 'Check-in', title: 'Ogni settimana', text: item })),
    ...program.checkin.videos.map((item) => ({ where: 'Check-in', title: 'Video da mandare', text: item })),
  ]
  for (const item of guide) {
    if (matches(item.title, item.text)) hits.push({ kind: 'guide', where: item.where, title: item.title, snippet: item.text })
  }
  return hits
}
