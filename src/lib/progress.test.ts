import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/coach-program-fittizio.json'
import { parseCoachProgram } from './coachProgram'
import {
  adherence, averageMinutesBySession, blockTest, buildSignals, coachMessage, csvField, exerciseHeadline, exerciseSeries, exerciseStatus, improvedOver, parseMinutes, pushPull,
  repsDropping, sessionsToCsv, shiftBlock, weeklyProgression, weeklyReport, weightStalled,
} from './progress'
import type { Session, SessionExercise, SessionSet } from './workoutSession'

const parsed = parseCoachProgram(JSON.stringify(fixture))
if (!parsed.ok) throw new Error(parsed.errors.join('; '))
const program = parsed.program

const mkSet = (weight: number, reps: number, extra: Partial<SessionSet> = {}): SessionSet => ({ id: `s-${weight}-${reps}-${Math.random()}`, number: 1, kind: 'normal', weightKg: weight, reps, done: true, completedAt: '2026-12-01T10:00:00Z', rir: null, note: '', pain: false, ...extra })
const mkEx = (name: string, sets: SessionSet[], extra: Partial<SessionExercise> = {}): SessionExercise => ({
  id: `e-${name}-${Math.random()}`, position: 0, name, equipment: 'machine', primaryMuscles: ['chest'], secondaryMuscles: [], catalogId: `cat-${name}`, userExerciseId: null, plannedSets: null, plannedRepsMin: null, plannedRepsMax: null, plannedRestSeconds: null,
  status: 'done', note: '', supersetGroup: null, planExerciseId: null, planMuscle: null, sets, ...extra,
})
const mkSession = (date: string, exercises: SessionExercise[], extra: Partial<Session> = {}): Session => ({
  id: `s-${date}-${Math.random()}`, date, startedAt: `${date}T10:00:00Z`, endedAt: `${date}T11:15:00Z`, planId: null, dayId: null, planName: null, dayName: 'Giorno', note: '', status: 'completed', lastActivityAt: `${date}T11:00:00Z`, pauses: [], planKey: null, planSessionId: null, weekIndex: null, exercises, ...extra,
})

describe('exerciseSeries / stato / titolo', () => {
  const sessions = [
    mkSession('2026-11-23', [mkEx('Hack', [mkSet(100, 8), mkSet(100, 7)])]),
    mkSession('2026-11-30', [mkEx('Hack', [mkSet(105, 6), mkSet(100, 8)])]),
    mkSession('2026-12-07', [mkEx('Hack', [mkSet(110, 6)])]),
  ]
  const [hack] = exerciseSeries(sessions)
  it('un punto per seduta: carico massimo, ripetizioni a quel carico, volume', () => {
    expect(hack!.points).toHaveLength(3)
    expect(hack!.points[0]).toMatchObject({ topWeightKg: 100, repsAtTop: 8, workSets: 2, volumeKg: 1500 })
    expect(hack!.points[2]).toMatchObject({ topWeightKg: 110, repsAtTop: 6 })
  })
  it('stato e titolo con la conclusione', () => {
    expect(exerciseStatus(hack!.points)).toBe('growing')
    expect(exerciseHeadline(hack!)).toBe('Hack +10 kg in 2 settimane')
  })
  it('una sola misura: nessun andamento', () => {
    const [single] = exerciseSeries([sessions[0]!])
    expect(exerciseStatus(single!.points)).toBe('new')
    expect(exerciseHeadline(single!)).toContain('una sola misura')
  })
  it('bozze, esercizi saltati e riscaldamenti non fanno punto', () => {
    expect(exerciseSeries([mkSession('2026-11-23', [mkEx('X', [mkSet(50, 8)])], { status: 'auto_closed_draft' })])).toHaveLength(0)
    expect(exerciseSeries([mkSession('2026-11-23', [mkEx('X', [mkSet(50, 8)], { status: 'skipped' }), mkEx('Y', [mkSet(20, 12, { kind: 'warmup' })])])])).toHaveLength(0)
  })
  it('stesso esercizio con nome diverso ma stessa libreria resta una serie', () => {
    const a = mkEx('Pressa', [mkSet(100, 8)], { catalogId: 'k' })
    const b = mkEx('Pressa 45°', [mkSet(110, 8)], { catalogId: 'k' })
    expect(exerciseSeries([mkSession('2026-11-23', [a]), mkSession('2026-11-30', [b])])).toHaveLength(1)
  })
})

describe('improvedOver / repsDropping', () => {
  it('più carico, o stesso carico con più ripetizioni', () => {
    expect(improvedOver({ topWeightKg: 100, repsAtTop: 8 }, { topWeightKg: 102.5, repsAtTop: 6 })).toBe(true)
    expect(improvedOver({ topWeightKg: 100, repsAtTop: 8 }, { topWeightKg: 100, repsAtTop: 9 })).toBe(true)
    expect(improvedOver({ topWeightKg: 100, repsAtTop: 8 }, { topWeightKg: 100, repsAtTop: 8 })).toBe(false)
    expect(improvedOver({ topWeightKg: 100, repsAtTop: 8 }, { topWeightKg: 95, repsAtTop: 12 })).toBe(false)
  })
  it('due cali di fila allo stesso carico', () => {
    const p = (reps: number, kg = 100) => ({ date: 'd', sessionId: 's', weekIndex: null, topWeightKg: kg, repsAtTop: reps, e1rm: null, volumeKg: 0, workSets: 3 })
    expect(repsDropping([p(8), p(7), p(6)])).toBe(true)
    expect(repsDropping([p(8), p(7), p(7)])).toBe(false)
    expect(repsDropping([p(8), p(7, 95), p(6)])).toBe(false)
    expect(repsDropping([p(7), p(6)])).toBe(false)
  })
})

describe('weeklyProgression', () => {
  it('indica se ogni settimana ha almeno una rip. o un kg in più', () => {
    const series = exerciseSeries([
      mkSession('2026-12-02', [mkEx('A', [mkSet(100, 8)])]),
      mkSession('2026-12-09', [mkEx('A', [mkSet(100, 9)])]),
      mkSession('2026-12-16', [mkEx('A', [mkSet(100, 9)])]),
    ])
    const realWeeks = [{ number: 1, startDate: '2026-11-30', endDate: '2026-12-06' }, { number: 2, startDate: '2026-12-07', endDate: '2026-12-13' }, { number: 3, startDate: '2026-12-14', endDate: '2026-12-20' }]
    const result = weeklyProgression(series, realWeeks, '2026-12-20')
    expect(result.map((item) => item.state)).toEqual(['baseline', 'ok', 'miss'])
    expect(result[1]!.improved).toEqual(['A'])
  })
  it('settimane future non compaiono', () => {
    expect(weeklyProgression([], [{ number: 1, startDate: '2026-12-30', endDate: '2027-01-05' }], '2026-12-20')).toEqual([])
  })
})

describe('adherence / shiftBlock', () => {
  it('conta previste, fatte e perse (oggi non è ancora perso)', () => {
    const week = program.weeks[0]!
    const first = program.sessions[0]!
    const done = mkSession(week.startDate, [], { planKey: program.id, planSessionId: first.id, weekIndex: 1 })
    const result = adherence(program, [done], program.weeks[1]!.startDate)
    expect(result.done).toBe(1)
    expect(result.planned).toBeGreaterThanOrEqual(program.sessions.length)
    expect(result.missed.every((item) => item.week === 1)).toBe(true)
  })
  it('lo slittamento sposta le settimane dopo e ricorda di aver gestito le sedute perse', () => {
    const shifted = shiftBlock(program, 1, 3, '2026-12-10')
    expect(shifted.weeks[0]!.endDate > program.weeks[0]!.endDate).toBe(true)
    expect(shifted.weeks[1]!.startDate > program.weeks[1]!.startDate).toBe(true)
    expect(shifted.endDate).toBe(shifted.weeks[shifted.weeks.length - 1]!.endDate)
    expect(shifted.shifts).toHaveLength(1)
    expect(adherence(shifted, [], '2026-12-12').missed.filter((item) => item.date <= '2026-12-10')).toEqual([])
  })
})

describe('durate e test di fine blocco', () => {
  it('legge i minuti dal testo della scheda', () => {
    expect(parseMinutes("~77'")).toBe(77)
    expect(parseMinutes('Circa 69-77 minuti')).toBe(77)
    expect(parseMinutes('boh')).toBeNull()
  })
  it('durata media per seduta del piano', () => {
    const s = mkSession('2026-12-01', [], { planSessionId: 'lunedi' })
    expect(averageMinutesBySession([s, mkSession('2026-12-08', [], { planSessionId: 'lunedi', endedAt: '2026-12-08T11:45:00Z' })]).get('lunedi')).toEqual({ minutes: 90, count: 2 })
  })
  it('confronta settimana iniziale e finale per gli esercizi del test', () => {
    const id = program.blockTest!.exerciseIds[0]!
    const first = mkSession('2026-12-01', [mkEx('Squat', [mkSet(80, 8)], { planExerciseId: id })], { planKey: program.id, weekIndex: program.blockTest!.fromWeek })
    const last = mkSession('2026-12-20', [mkEx('Squat', [mkSet(90, 8)], { planExerciseId: id })], { planKey: program.id, weekIndex: program.blockTest!.toWeek })
    const row = blockTest(program, [first, last]).find((item) => item.exerciseId === id)!
    expect(row.from).toEqual({ weightKg: 80, reps: 8 })
    expect(row.to).toEqual({ weightKg: 90, reps: 8 })
  })
})

describe('bilanciamento', () => {
  it('spinta e tirata nel periodo', () => {
    const range = { from: '2026-12-01', to: '2026-12-07' }
    const s = mkSession('2026-12-02', [mkEx('P', [mkSet(50, 8), mkSet(50, 8)], { planMuscle: 'petto' }), mkEx('R', [mkSet(50, 8)], { planMuscle: 'dorso' })])
    expect(pushPull([s], range)).toEqual({ push: 2, pull: 1, ratio: 2 })
    expect(pushPull([], range).ratio).toBeNull()
  })
})

describe('segnali', () => {
  const logs = (values: number[]) => values.map((kg, index) => ({ date: `2026-11-${String(index + 1).padStart(2, '0')}`, kg }))
  it('peso fermo da 2 settimane', () => {
    const flat = logs(Array.from({ length: 28 }, () => 75))
    expect(weightStalled(flat, '2026-11-28')?.stalled).toBe(true)
    const rising = logs(Array.from({ length: 28 }, (_, i) => 75 + i * 0.05))
    expect(weightStalled(rising, '2026-11-28')?.stalled).toBe(false)
    expect(weightStalled([], '2026-11-28')).toBeNull()
  })
  it('sonno e fatica usano le soglie della scheda; senza soglia niente avviso', () => {
    const base = { program, series: [], weights: [], missed: [], sessions: [], today: '2026-12-10' }
    const checkins = [{ week: 2, values: { sleepHours: 5.5, fatigue: 9 } }]
    const withThresholds = buildSignals({ ...base, checkins })
    expect(withThresholds.map((item) => item.id)).toEqual(expect.arrayContaining(['sleep', 'fatigue']))
    const without = buildSignals({ ...base, program: { ...program, signals: {} }, checkins })
    expect(without).toEqual([])
  })
  it('più sedute saltate e dolore segnalato', () => {
    const missed = [{ week: 1, sessionId: 'a', title: 'A', date: 'd1' }, { week: 1, sessionId: 'b', title: 'B', date: 'd2' }]
    const painful = mkSession('2026-12-02', [mkEx('X', [mkSet(50, 8, { pain: true })])])
    const result = buildSignals({ program, series: [], weights: [], checkins: [], missed, sessions: [painful], today: '2026-12-10' })
    expect(result.map((item) => item.id)).toEqual(['missed', 'pain'])
    expect(coachMessage(result, 2)).toContain('settimana 2')
  })
})

describe('report e CSV', () => {
  it('il report riporta sedute, serie contro target e segnali', () => {
    const week = program.weeks[0]!
    const text = weeklyReport({ program, week, sessions: [], progress: null, signals: [{ id: 'x', title: 'Segnale', detail: '' }], today: week.endDate })
    expect(text).toContain(`settimana ${week.number}`)
    expect(text).toContain('Sedute fatte: 0')
    expect(text).toContain('- Segnale')
  })
  it('CSV: escape e protezione dalle formule, solo serie fatte e confermate', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('di "x"')).toBe('"di ""x"""')
    expect(csvField('=SOMMA(A1)')).toBe("'=SOMMA(A1)")
    expect(csvField(null)).toBe('')
    const done = mkSession('2026-12-02', [mkEx('Panca, piana', [mkSet(50, 8, { note: '=cmd' }), { ...mkSet(50, 7), done: false }])])
    const draft = mkSession('2026-12-03', [mkEx('Bozza', [mkSet(10, 10)])], { status: 'auto_closed_draft' })
    const lines = sessionsToCsv([done, draft]).trim().split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('"Panca, piana"')
    expect(lines[1]).toContain("'=cmd")
  })
})
