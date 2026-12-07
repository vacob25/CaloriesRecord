import { describe, expect, it } from 'vitest'

import { carryForward, moveExercise, nextSlot, parseTempo, restClock, restState, setSequence, substituteExercise, tempoCues } from './workoutFlow'
import type { Session, SessionExercise, SessionSet } from './workoutSession'

const mkSet = (id: string, done = false, completedAt: string | null = null): SessionSet => ({ id, number: 1, kind: 'normal', weightKg: 10, reps: 8, done, completedAt, rir: null, note: '', pain: false })
const mkEx = (id: string, sets: number, group: string | null, extra: Partial<SessionExercise> = {}): SessionExercise => ({
  id, position: 0, name: id, equipment: 'machine', primaryMuscles: ['quadriceps'], secondaryMuscles: [], catalogId: null, userExerciseId: null,
  plannedSets: sets, plannedRepsMin: 8, plannedRepsMax: 10, plannedRestSeconds: 90, status: 'todo', note: '', supersetGroup: group, planExerciseId: id, planMuscle: 'quadricipiti',
  sets: Array.from({ length: sets }, (_, i) => mkSet(`${id}-${i + 1}`)), ...extra,
})
const sessionOf = (exercises: SessionExercise[]) => ({ exercises }) as Session

describe('setSequence', () => {
  it('esercizi singoli in ordine', () => {
    expect(setSequence([mkEx('a', 2, null), mkEx('b', 1, null)]).map((slot) => slot.setId)).toEqual(['a-1', 'a-2', 'b-1'])
  })
  it('superserie alternata con numero di serie diverso (4 e 3)', () => {
    const slots = setSequence([mkEx('calf', 4, 'a'), mkEx('crunch', 3, 'a'), mkEx('next', 1, null)])
    expect(slots.map((slot) => slot.setId)).toEqual(['calf-1', 'crunch-1', 'calf-2', 'crunch-2', 'calf-3', 'crunch-3', 'calf-4', 'next-1'])
  })
})

describe('nextSlot', () => {
  it('prima serie non fatta, saltando gli esercizi saltati', () => {
    const calf = mkEx('calf', 2, null)
    calf.sets[0]!.done = true
    expect(nextSlot(sessionOf([calf, mkEx('x', 1, null)]))?.setId).toBe('calf-2')
    expect(nextSlot(sessionOf([{ ...calf, status: 'skipped' }, mkEx('x', 1, null)]))?.setId).toBe('x-1')
    calf.sets[1]!.done = true
    expect(nextSlot(sessionOf([calf]))).toBeNull()
  })
})

describe('restState / restClock', () => {
  it('a metà superserie non c\'è recupero, a fine coppia sì', () => {
    const a = mkEx('a', 2, 'a')
    const b = mkEx('b', 2, 'a')
    a.sets[0]!.done = true
    a.sets[0]!.completedAt = '2026-12-06T10:00:00.000Z'
    expect(restState(sessionOf([a, b]))).toMatchObject({ nextImmediately: true, targetSeconds: null })
    b.sets[0]!.done = true
    b.sets[0]!.completedAt = '2026-12-06T10:00:30.000Z'
    expect(restState(sessionOf([a, b]))).toMatchObject({ nextImmediately: false, targetSeconds: 90, since: '2026-12-06T10:00:30.000Z' })
  })
  it('il conto dipende dagli orari, non dai tick', () => {
    const state = { since: '2026-12-06T10:00:00.000Z', targetSeconds: 90, nextImmediately: false, exerciseId: 'a' }
    expect(restClock(state, '2026-12-06T10:00:30.000Z', 0)).toEqual({ elapsed: 30, remaining: 60, done: false })
    expect(restClock(state, '2026-12-06T10:05:00.000Z', 0)).toMatchObject({ remaining: 0, done: true })
    expect(restClock(state, '2026-12-06T10:01:40.000Z', 30)).toMatchObject({ remaining: 20, done: false })
  })
  it('senza serie fatte → null', () => {
    expect(restState(sessionOf([mkEx('a', 2, null)]))).toBeNull()
  })
})

describe('tempo', () => {
  it('legge 3-1-X e 2-0-1-1', () => {
    expect(parseTempo('3-1-X')?.map((phase) => phase.seconds)).toEqual([3, 1, null])
    expect(parseTempo('2-0-1-1')).toHaveLength(4)
    expect(parseTempo('Esplosivo')).toBeNull()
    expect(tempoCues(parseTempo('3-1-X')!)).toEqual([0, 3, 4])
  })
})

describe('riordino e sostituzione', () => {
  it('moveExercise scambia e rinumera, ai bordi non cambia', () => {
    const session = sessionOf([mkEx('a', 1, null), mkEx('b', 1, null)])
    const moved = moveExercise(session, 'b', -1)
    expect(moved.exercises.map((exercise) => [exercise.id, exercise.position])).toEqual([['b', 0], ['a', 1]])
    expect(moveExercise(session, 'a', -1)).toBe(session)
  })
  it('substituteExercise mantiene il legame col piano, registra la sostituzione e non tocca le serie fatte', () => {
    const hack = mkEx('hack', 2, null, { name: 'Hack squat' })
    hack.sets[0]!.done = true
    const result = substituteExercise(sessionOf([hack]), 'hack', { name: 'Pressa 45°', equipment: 'machine', primaryMuscles: ['quadriceps'], secondaryMuscles: [], catalogId: 'c1', userExerciseId: null }, undefined).exercises[0]!
    expect(result.name).toBe('Pressa 45°')
    expect(result.planExerciseId).toBe('hack')
    expect(result.planMuscle).toBe('quadricipiti')
    expect(result.note).toContain('Sostituito: Hack squat → Pressa 45°')
    expect(result.sets[0]!.done).toBe(true)
    const again = substituteExercise(sessionOf([result]), 'hack', { name: 'Leg press', equipment: 'machine', primaryMuscles: ['quadriceps'], secondaryMuscles: [], catalogId: null, userExerciseId: null }, undefined).exercises[0]!
    expect(again.note).toContain('Sostituito: Hack squat → Leg press')
  })
})

describe('carryForward', () => {
  const empty = (id: string): SessionSet => ({ ...mkSet(id), weightKg: null, reps: null })
  it('la serie dopo vuota riprende peso e ripetizioni', () => {
    const sets = [{ ...mkSet('s1', true), weightKg: 40, reps: 8 }, empty('s2'), empty('s3')]
    expect(carryForward(sets, 's1')).toEqual({ setId: 's2', patch: { weightKg: 40, reps: 8 } })
  })
  it('valori già presenti restano; solo quelli mancanti', () => {
    const sets = [{ ...mkSet('s1', true), weightKg: 40, reps: 8 }, { ...empty('s2'), weightKg: 42.5 }]
    expect(carryForward(sets, 's1')).toEqual({ setId: 's2', patch: { reps: 8 } })
    expect(carryForward([mkSet('s1', true), mkSet('s2')], 's1')).toBeNull()
  })
  it('salta il riscaldamento e le serie già fatte; ultima serie → niente', () => {
    const warm: SessionSet = { ...empty('w'), kind: 'warmup' }
    const sets = [{ ...mkSet('s1', true), weightKg: 40, reps: 8 }, warm, { ...empty('s2'), done: true }, empty('s3')]
    expect(carryForward(sets, 's1')?.setId).toBe('s3')
    expect(carryForward(sets, 's3')).toBeNull()
  })
})
