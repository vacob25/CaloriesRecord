import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/coach-program-fittizio.json'
import { coachProgramSchema, weekOn } from './coachProgram'
import { buildCoachSession, planCoachSession } from './coachWorkout'
import {
  blockWeek,
  bestSet,
  detectRecords,
  directSets,
  e1rm,
  exerciseVolume,
  secondarySets,
  sessionVolumeKg,
  setVolume,
} from './workoutStats'
import type { Session, SessionSet } from './workoutSession'

const program = coachProgramSchema.parse(fixture)
let counter = 0
const newId = () => `id-${++counter}`

const set = (weightKg: number | null, reps: number | null, extra: Partial<SessionSet> = {}): SessionSet => ({
  id: newId(), number: 1, kind: 'normal', weightKg, reps, done: true, completedAt: '2026-01-05T10:00:00Z', rir: null, note: '', pain: false, ...extra,
})

/** Allenamento del piano con TUTTE le serie previste fatte. */
function completedSession(sessionIndex: number, week: number, date: string, status: Session['status'] = 'completed'): Session {
  const session = program.sessions[sessionIndex]!
  const planned = planCoachSession(program, session, week)
  const built = buildCoachSession({ id: newId(), date, now: `${date}T08:00:00.000Z`, program, session, week, planned, resolved: planned.map(() => ({ catalogId: null, userExerciseId: 'u', exercise: null })), last: new Map() }, newId)
  return {
    ...built,
    status,
    endedAt: status === 'completed' ? `${date}T09:00:00.000Z` : null,
    exercises: built.exercises.map((exercise) => ({ ...exercise, status: 'done', sets: exercise.sets.map((s) => ({ ...s, weightKg: 50, done: true, completedAt: `${date}T08:30:00.000Z` })) })),
  }
}

describe('e1RM (Epley)', () => {
  it('peso × (1 + rip/30), arrotondato a 0,1', () => {
    expect(e1rm(100, 5)).toBe(116.7)
    expect(e1rm(60, 8)).toBe(76)
    expect(e1rm(80, 10)).toBe(106.7)
  })
  it('una ripetizione = il peso', () => expect(e1rm(120, 1)).toBe(120))
  it('dati mancanti o nulli → null', () => {
    expect(e1rm(null, 5)).toBeNull()
    expect(e1rm(100, null)).toBeNull()
    expect(e1rm(0, 5)).toBeNull()
    expect(e1rm(100, 0)).toBeNull()
  })
})

describe('volume', () => {
  it('kg × rip., senza riscaldamenti né serie non fatte', () => {
    const sets = [set(100, 5), set(100, 5, { kind: 'warmup' }), set(100, 5, { done: false }), set(60, null)]
    expect(setVolume(sets[0]!)).toBe(500)
    expect(setVolume(sets[3]!)).toBe(0)
    expect(exerciseVolume({ sets })).toBe(500)
  })
  it('somma sulla sessione', () => {
    const session = completedSession(1, 1, '2026-01-08')
    // panca 3×(50×8) + croci 1×(50×12) — le ripetizioni partono dal minimo del range
    expect(sessionVolumeKg(session)).toBe(3 * 50 * 8 + 50 * 12)
  })
})

describe('bestSet', () => {
  it('sceglie il massimale stimato più alto', () => {
    const sets = [set(80, 8), set(90, 4), set(70, 12)]
    // 101,3 · 102 · 98 → 90×4
    expect(bestSet(sets)).toBe(sets[1])
  })
  it('a parità di e1RM vince più peso', () => {
    const light = set(90, 3) // 90 × 1,1 = 99
    const heavy = set(99, 1) // 99
    expect(bestSet([light, heavy])).toBe(heavy)
    expect(bestSet([heavy, light])).toBe(heavy)
  })
  it('ignora riscaldamenti e serie non fatte; nessuna serie valida → null', () => {
    expect(bestSet([set(200, 5, { kind: 'warmup' }), set(200, 5, { done: false })])).toBeNull()
    expect(bestSet([])).toBeNull()
  })
})

describe('detectRecords', () => {
  const history = [set(80, 8), set(80, 6), set(70, 10)]
  it('più peso di sempre', () => expect(detectRecords(history, set(85, 4))).toContain('weight'))
  it('più ripetizioni a parità di peso', () => expect(detectRecords(history, set(80, 9))).toContain('reps'))
  it('e1RM più alto', () => {
    expect(detectRecords(history, set(80, 9))).toContain('e1rm')
    expect(detectRecords(history, set(75, 8))).toEqual([]) // 95 < 101,3
  })
  it('stesso peso e ripetizioni = nessun record', () => expect(detectRecords(history, set(80, 8))).toEqual([]))
  it('ripetizioni a un peso mai usato non sono "più ripetizioni"', () => expect(detectRecords(history, set(60, 12))).not.toContain('reps'))
  it('senza storico non c\'è nulla da battere', () => expect(detectRecords([], set(100, 5))).toEqual([]))
  it('riscaldamenti e serie non fatte non sono record', () => {
    expect(detectRecords(history, set(200, 5, { kind: 'warmup' }))).toEqual([])
    expect(detectRecords(history, set(200, 5, { done: false }))).toEqual([])
  })
})

describe('serie dirette', () => {
  const range = { from: '2026-01-05', to: '2026-01-11' }

  it('una settimana completa del piano coincide con i target della scheda', () => {
    const week = [completedSession(0, 1, '2026-01-05'), completedSession(1, 1, '2026-01-08')]
    const totals = directSets(week, range)
    for (const target of program.weeklyTargets) expect(totals[target.muscle], target.muscle).toBe(target.sets)
    expect(Object.keys(totals).sort()).toEqual(program.weeklyTargets.map((t) => t.muscle).sort())
  })

  it('i riscaldamenti non contano, né le serie non spuntate', () => {
    const session = completedSession(1, 1, '2026-01-08')
    session.exercises[0]!.sets[0]!.kind = 'warmup'
    session.exercises[0]!.sets[1]!.done = false
    expect(directSets([session], range).petto).toBe(1 + 1) // 1 serie panca rimasta + 1 croci
  })

  it('le bozze e gli allenamenti in corso non contano', () => {
    expect(directSets([completedSession(0, 1, '2026-01-05', 'auto_closed_draft'), completedSession(0, 1, '2026-01-06', 'active')], range)).toEqual({})
  })

  it('conta solo i giorni dell\'intervallo (estremi inclusi)', () => {
    const out = [completedSession(0, 1, '2026-01-04'), completedSession(0, 1, '2026-01-12')]
    const inside = [completedSession(0, 1, '2026-01-05'), completedSession(0, 1, '2026-01-11')]
    expect(directSets(out, range)).toEqual({})
    expect(directSets(inside, range).gambe).toBe(10)
  })

  it('senza muscolo del piano usa il primo primario dell\'esercizio', () => {
    const session = completedSession(0, 1, '2026-01-05')
    session.exercises = session.exercises.map((exercise) => ({ ...exercise, planMuscle: null, primaryMuscles: ['quadriceps'] }))
    expect(directSets([session], range)).toEqual({ quadriceps: 8 })
  })

  it('i muscoli secondari si tracciano a parte e non entrano nel target', () => {
    const session = completedSession(0, 1, '2026-01-05')
    session.exercises[1]!.secondaryMuscles = ['glutes', 'hamstrings']
    expect(secondarySets([session], range)).toEqual({ glutes: 3, hamstrings: 3 })
    expect(directSets([session], range).glutes).toBeUndefined()
  })
})

describe('settimana del blocco', () => {
  it('dalla data, con gli estremi inclusi; fuori dal blocco → null', () => {
    expect(blockWeek(program.weeks, '2026-01-05')).toBe(1)
    expect(blockWeek(program.weeks, '2026-01-11')).toBe(1)
    expect(blockWeek(program.weeks, '2026-01-12')).toBe(2)
    expect(blockWeek(program.weeks, '2026-01-25')).toBe(3)
    expect(blockWeek(program.weeks, '2026-01-04')).toBeNull()
    expect(blockWeek(program.weeks, '2026-01-26')).toBeNull()
  })
  it('coincide con weekOn del piano', () => {
    for (const day of ['2026-01-05', '2026-01-13', '2026-01-25', '2026-02-01']) expect(blockWeek(program.weeks, day)).toBe(weekOn(program, day)?.number ?? null)
  })
})
