import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/coach-program-fittizio.json'
import { buildBodyMap, daysAgoText, levelOf, periodSpec, regionOfKey, targetsOf, trendOf } from './bodyMap'
import { parseCoachProgram } from './coachProgram'
import type { Session, SessionExercise, SessionSet } from './workoutSession'

const parsed = parseCoachProgram(JSON.stringify(fixture))
if (!parsed.ok) throw new Error(parsed.errors.join('; '))
const program = parsed.program

const sets = (count: number, kind: SessionSet['kind'] = 'normal'): SessionSet[] =>
  Array.from({ length: count }, (_, index) => ({ id: `s${index}`, number: index + 1, kind, weightKg: 50, reps: 8, done: true, completedAt: '2026-12-02T10:00:00Z', rir: null, note: '', pain: false }))
const exercise = (planMuscle: string | null, count: number, name = 'Es', kind: SessionSet['kind'] = 'normal'): SessionExercise => ({
  id: name, position: 0, name, equipment: 'machine', primaryMuscles: ['chest'], secondaryMuscles: [], catalogId: null, userExerciseId: null, plannedSets: null, plannedRepsMin: null, plannedRepsMax: null, plannedRestSeconds: null,
  status: 'done', note: '', supersetGroup: null, planExerciseId: null, planMuscle, sets: sets(count, kind),
})
const session = (date: string, exercises: SessionExercise[], status: Session['status'] = 'completed'): Session => ({
  id: date, date, startedAt: `${date}T10:00:00Z`, endedAt: `${date}T11:00:00Z`, planId: null, dayId: null, planName: null, dayName: null, note: '', status, lastActivityAt: `${date}T11:00:00Z`, pauses: [], planKey: null, planSessionId: null, weekIndex: null, exercises,
})
const range = { from: '2026-11-30', to: '2026-12-06' }
const targets = new Map([['petto', 10], ['quadricipiti', 6], ['salti', 4]])

describe('levelOf', () => {
  it('soglie: 0 grigio, 1-69 % giallo, 70 % rosso, oltre 100 % rosso intenso', () => {
    expect(levelOf(0, 10)).toBe('none')
    expect(levelOf(1, 10)).toBe('partial')
    expect(levelOf(6, 10)).toBe('partial') // 60 %
    expect(levelOf(7, 10)).toBe('full') // 70 %
    expect(levelOf(10, 10)).toBe('full') // 100 %
    expect(levelOf(11, 10)).toBe('over')
    expect(levelOf(6, 9)).toBe('partial') // 66,7 %
    expect(levelOf(5, 7)).toBe('full') // 71,4 %
  })
  it('senza target non si colora', () => {
    expect(levelOf(5, null)).toBe('untargeted')
    expect(levelOf(5, 0)).toBe('untargeted')
  })
})

describe('regionOfKey', () => {
  it('chiavi della scheda e della libreria arrivano alla stessa regione', () => {
    expect(regionOfKey('petto')).toBe('chest')
    expect(regionOfKey('chest')).toBe('chest')
    expect(regionOfKey('salti')).toBeNull()
    expect(regionOfKey('neck')).toBeNull()
  })
})

describe('buildBodyMap', () => {
  it('conta le serie di lavoro sul muscolo del piano e confronta col target', () => {
    const data = buildBodyMap([session('2026-12-02', [exercise('petto', 4), exercise('petto', 3, 'B'), exercise('quadricipiti', 6, 'Q')])], range, targets, 1)
    expect(data.regions.chest).toMatchObject({ sets: 7, target: 10, level: 'full', lastDate: '2026-12-02' })
    expect(data.regions.quads.level).toBe('full')
    expect(data.regions.abs.level).toBe('untargeted')
    expect([...data.regions.chest.exercises].sort()).toEqual(['B', 'Es'])
  })
  it('i riscaldamenti non contano e una regione ferma resta grigia', () => {
    const data = buildBodyMap([session('2026-12-02', [exercise('petto', 5, 'W', 'warmup')])], range, targets, 1)
    expect(data.regions.chest.level).toBe('none')
    expect(data.regions.chest.lastDate).toBeNull()
  })
  it('le bozze non confermate e le sedute fuori periodo non colorano', () => {
    const data = buildBodyMap([session('2026-12-02', [exercise('petto', 9)], 'auto_closed_draft'), session('2026-11-20', [exercise('petto', 9)])], range, targets, 1)
    expect(data.regions.chest).toMatchObject({ sets: 0, level: 'none' })
  })
  it('target moltiplicato per le settimane del periodo; salti separati', () => {
    const data = buildBodyMap([session('2026-12-02', [exercise('petto', 8), exercise('salti', 4, 'J')])], range, targets, 4)
    expect(data.regions.chest).toMatchObject({ target: 40, level: 'partial' })
    expect(data.jumps).toEqual({ sets: 4, target: 16, level: 'partial' })
  })
  it('esercizi di libreria senza piano usano il muscolo primario', () => {
    const data = buildBodyMap([session('2026-12-02', [exercise(null, 3, 'Lib')])], range, targets, 1)
    expect(data.regions.chest.sets).toBe(3)
  })
})

describe('periodSpec', () => {
  it('settimana, 4 settimane e blocco', () => {
    expect(periodSpec('week', '2026-12-03', program).range).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    const four = periodSpec('4weeks', '2026-12-03', program)
    expect(four.range).toEqual({ from: '2026-11-09', to: '2026-12-06' })
    expect(four.weeks).toBe(4)
    expect(four.previous).toEqual({ from: '2026-10-12', to: '2026-11-08' })
    const block = periodSpec('block', '2026-12-03', program)
    expect(block.range.from).toBe(program.startDate)
    expect(block.weeks).toBeGreaterThanOrEqual(1)
    expect(periodSpec('session', '2026-12-03', null, '2026-12-01').range).toEqual({ from: '2026-12-01', to: '2026-12-01' })
  })
})

describe('trendOf / daysAgoText / targetsOf', () => {
  it('trend e giorni fa', () => {
    expect(trendOf(8, 5)).toBe('up')
    expect(trendOf(3, 5)).toBe('down')
    expect(trendOf(5, 5)).toBe('same')
    expect(trendOf(5, null)).toBeNull()
    expect(daysAgoText('2026-12-03', '2026-12-03')).toBe('oggi')
    expect(daysAgoText('2026-12-02', '2026-12-03')).toBe('ieri')
    expect(daysAgoText('2026-11-30', '2026-12-03')).toBe('3 giorni fa')
  })
  it('i target vengono dalla scheda', () => {
    expect(targetsOf(program).size).toBe(program.weeklyTargets.length)
    expect(targetsOf(null).size).toBe(0)
  })
})
