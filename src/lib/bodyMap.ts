import { addDays, weekRange } from './dates'
import type { CoachProgram } from './coachProgram'
import type { Session } from './workoutSession'
import { countsInStats, directKey, isWorkSet } from './workoutStats'

// Mappa del corpo (Gym V2, ADR-100). Solo logica pura: da serie dirette e target del piano a livello di colore per regione.
// Il target è la tabella delle serie dirette settimanali della scheda, non un confronto fra muscoli: così non c'è sempre
// qualcosa di rosso anche con volume bassissimo. Le bozze non confermate non contano (`countsInStats`).

export type RegionId =
  | 'chest' | 'delt_front' | 'delt_side' | 'delt_rear' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'quads' | 'calves'
  | 'traps' | 'back' | 'lower_back' | 'glutes' | 'hamstrings'
export type View = 'front' | 'back'

export interface Region {
  id: RegionId
  label: string
  /** Chiave del muscolo nella scheda (weeklyTargets) a cui la regione corrisponde; null = il piano non ha un target per lei. */
  planKey: string | null
  views: readonly View[]
}

export const REGIONS: readonly Region[] = [
  { id: 'chest', label: 'Petto', planKey: 'petto', views: ['front'] },
  { id: 'delt_front', label: 'Deltoidi anteriori', planKey: 'deltoidi_anteriori', views: ['front'] },
  { id: 'delt_side', label: 'Deltoidi laterali', planKey: 'spalle_laterali', views: ['front', 'back'] },
  { id: 'delt_rear', label: 'Deltoidi posteriori', planKey: 'deltoidi_posteriori', views: ['back'] },
  { id: 'biceps', label: 'Bicipiti', planKey: 'bicipiti', views: ['front'] },
  { id: 'triceps', label: 'Tricipiti', planKey: 'tricipiti', views: ['back'] },
  { id: 'forearms', label: 'Avambracci', planKey: null, views: ['front', 'back'] },
  { id: 'abs', label: 'Addome', planKey: 'addome', views: ['front'] },
  { id: 'quads', label: 'Quadricipiti', planKey: 'quadricipiti', views: ['front'] },
  { id: 'calves', label: 'Polpacci', planKey: 'polpacci', views: ['front', 'back'] },
  { id: 'traps', label: 'Trapezi', planKey: null, views: ['back'] },
  { id: 'back', label: 'Dorso', planKey: 'dorso', views: ['back'] },
  { id: 'lower_back', label: 'Lombari', planKey: null, views: ['back'] },
  { id: 'glutes', label: 'Glutei', planKey: 'glutei', views: ['back'] },
  { id: 'hamstrings', label: 'Femorali', planKey: 'femorali', views: ['back'] },
]

export const JUMPS_KEY = 'salti'

/** Chiave di un esercizio (della scheda o della libreria) → regione. I salti non sono un muscolo: null. */
const KEY_TO_REGION: Record<string, RegionId | null> = {
  petto: 'chest', chest: 'chest',
  deltoidi_anteriori: 'delt_front', spalle_laterali: 'delt_side', shoulders: 'delt_side', deltoidi_posteriori: 'delt_rear',
  bicipiti: 'biceps', biceps: 'biceps', tricipiti: 'triceps', triceps: 'triceps', forearms: 'forearms',
  addome: 'abs', abdominals: 'abs', quadricipiti: 'quads', quadriceps: 'quads', polpacci: 'calves', calves: 'calves',
  traps: 'traps', dorso: 'back', lats: 'back', upper_back: 'back', lower_back: 'lower_back',
  glutei: 'glutes', glutes: 'glutes', femorali: 'hamstrings', hamstrings: 'hamstrings',
}
export const regionOfKey = (key: string): RegionId | null => KEY_TO_REGION[key] ?? null

export type Level = 'none' | 'partial' | 'full' | 'over' | 'untargeted'

export const LEVEL_TEXT: Record<Level, string> = {
  none: 'Non allenato',
  untargeted: 'Nessun target nel piano',
  partial: 'Parziale (sotto il 70 % del target)',
  full: 'Pieno (dal 70 % del target)',
  over: 'Oltre il target',
}

/** Soglie: 0 = grigio; sotto il 70 % giallo; dal 70 % rosso; oltre il 100 % rosso intenso. Senza target: nessun colore. */
export const FULL_FROM = 0.7
export function levelOf(sets: number, target: number | null): Level {
  if (target === null || target <= 0) return 'untargeted'
  if (sets <= 0) return 'none'
  const ratio = sets / target
  return ratio > 1 ? 'over' : ratio >= FULL_FROM ? 'full' : 'partial'
}

export type Period = 'session' | 'week' | '4weeks' | 'block'
export const PERIOD_LABEL: Record<Period, string> = { session: 'Questa seduta', week: 'Questa settimana', '4weeks': 'Ultime 4 settimane', block: 'Blocco' }

export interface PeriodSpec {
  range: { from: string; to: string }
  /** Quante "settimane di target" copre il periodo (il target si moltiplica). */
  weeks: number
  /** Periodo precedente, della stessa durata, per il trend; null se non ha senso (seduta, blocco). */
  previous: { from: string; to: string } | null
}

/**
 * Intervallo e moltiplicatore del target. Settimana = lun-dom di oggi; 4 settimane = questa e le 3 prima; blocco = dall'inizio
 * a oggi, con tante settimane di target quante ne sono iniziate (il target del piano è settimanale). Seduta = il giorno della seduta,
 * confrontata col target di una settimana.
 */
export function periodSpec(period: Period, today: string, program: CoachProgram | null, sessionDate?: string): PeriodSpec {
  const week = weekRange(today)
  if (period === 'session') {
    const day = sessionDate ?? today
    return { range: { from: day, to: day }, weeks: 1, previous: null }
  }
  if (period === 'week') return { range: { from: week.start, to: week.end }, weeks: 1, previous: { from: addDays(week.start, -7), to: addDays(week.start, -1) } }
  if (period === '4weeks') {
    const from = addDays(week.start, -21)
    return { range: { from, to: week.end }, weeks: 4, previous: { from: addDays(from, -28), to: addDays(from, -1) } }
  }
  if (!program) return { range: { from: week.start, to: week.end }, weeks: 1, previous: null }
  const started = program.weeks.filter((item) => item.startDate <= today).length
  return { range: { from: program.startDate, to: today < program.endDate ? today : program.endDate }, weeks: Math.max(1, started), previous: null }
}

export interface RegionStat {
  id: RegionId
  sets: number
  target: number | null
  /** Rapporto serie/target (1 = 100 %); null senza target. */
  ratio: number | null
  level: Level
  lastDate: string | null
  exercises: string[]
}

export interface BodyMapData {
  regions: Record<RegionId, RegionStat>
  jumps: { sets: number; target: number | null; level: Level }
}

const inRange = (date: string, range: { from: string; to: string }) => date >= range.from && date <= range.to

/** Serie dirette per regione nel periodo (solo allenamenti confermati) e confronto con i target del piano. */
export function buildBodyMap(sessions: readonly Session[], range: { from: string; to: string }, targets: ReadonlyMap<string, number>, weeks: number): BodyMapData {
  const sets = new Map<string, number>()
  const last = new Map<string, string>()
  const names = new Map<string, Map<string, string>>()
  let jumpSets = 0
  for (const session of sessions) {
    if (!countsInStats(session) || !inRange(session.date, range)) continue
    for (const exercise of session.exercises) {
      const count = exercise.sets.filter(isWorkSet).length
      if (count === 0) continue
      const key = directKey(exercise)
      if (key === JUMPS_KEY) {
        jumpSets += count
        continue
      }
      const region = key === null ? null : regionOfKey(key)
      if (region === null) continue
      sets.set(region, (sets.get(region) ?? 0) + count)
      if ((last.get(region) ?? '') < session.date) last.set(region, session.date)
      const list = names.get(region) ?? new Map<string, string>()
      list.set(exercise.name, session.date)
      names.set(region, list)
    }
  }
  const regions = {} as Record<RegionId, RegionStat>
  for (const region of REGIONS) {
    const weekly = region.planKey ? (targets.get(region.planKey) ?? null) : null
    const target = weekly === null ? null : weekly * weeks
    const done = sets.get(region.id) ?? 0
    regions[region.id] = {
      id: region.id,
      sets: done,
      target,
      ratio: target === null || target <= 0 ? null : done / target,
      level: levelOf(done, target),
      lastDate: last.get(region.id) ?? null,
      exercises: [...(names.get(region.id) ?? [])].sort((a, b) => b[1].localeCompare(a[1])).map(([name]) => name).slice(0, 4),
    }
  }
  const jumpWeekly = targets.get(JUMPS_KEY) ?? null
  const jumpTarget = jumpWeekly === null ? null : jumpWeekly * weeks
  return { regions, jumps: { sets: jumpSets, target: jumpTarget, level: levelOf(jumpSets, jumpTarget) } }
}

export const targetsOf = (program: CoachProgram | null): Map<string, number> => new Map(program?.weeklyTargets.map((item) => [item.muscle, item.sets]) ?? [])

/** Variazione rispetto al periodo precedente: più / meno / uguale; null se manca il confronto. */
export function trendOf(current: number, previous: number | null): 'up' | 'down' | 'same' | null {
  if (previous === null) return null
  return current > previous ? 'up' : current < previous ? 'down' : 'same'
}

/** "oggi", "ieri", "3 giorni fa" (giorni di calendario, regola 6). */
export function daysAgoText(date: string, today: string): string {
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000)
  if (days <= 0) return 'oggi'
  if (days === 1) return 'ieri'
  return `${days} giorni fa`
}
