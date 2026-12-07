import { describe, expect, it } from 'vitest'

import { KG_STEP, parseRirMin, progressedStart, shiftRir, suggestProgression, type HistorySession, type HistorySet } from './progression'

const set = (weightKg: number, reps: number, rir: number | null = 2): HistorySet => ({ kind: 'normal', weightKg, reps, rir, done: true })
const planned = { sets: 3, repsMin: 6, repsMax: 8, rirMin: 2 }

describe('shiftRir / parseRirMin', () => {
  it('sposta ogni numero', () => {
    expect(shiftRir('3 → 2', 1)).toBe('4 → 3')
    expect(shiftRir('2-3', 1)).toBe('3-4')
    expect(shiftRir('—', 1)).toBe('—')
    expect(shiftRir('1', -3)).toBe('0')
  })
  it('legge il RIR minimo', () => {
    expect(parseRirMin('3 → 2')).toBe(2)
    expect(parseRirMin('2-3')).toBe(2)
    expect(parseRirMin('—')).toBeNull()
  })
})

describe('suggestProgression', () => {
  const base = { equipment: 'barbell' as const, planned }
  it('tutte le serie al massimo con RIR giusto → sale di un gradino e riparte dal basso', () => {
    const result = suggestProgression({ ...base, current: [set(100, 8), set(100, 8), set(100, 8)], previous: [] })
    expect(result).toEqual({ kind: 'increase', weightKg: 100 + KG_STEP.barbell, restartReps: 6 })
  })
  it('gradino scelto nelle impostazioni al posto del predefinito', () => {
    const result = suggestProgression({ ...base, steps: { ...KG_STEP, barbell: 5 }, current: [set(100, 8), set(100, 8), set(100, 8)], previous: [] })
    expect(result).toEqual({ kind: 'increase', weightKg: 105, restartReps: 6 })
  })
  it('al massimo ma troppo vicino al limite → mantieni', () => {
    expect(suggestProgression({ ...base, current: [set(100, 8, 0), set(100, 8), set(100, 8)], previous: [] })?.kind).toBe('hold')
  })
  it('serie mancanti o ripetizioni sotto il massimo → niente', () => {
    expect(suggestProgression({ ...base, current: [set(100, 8), set(100, 8)], previous: [] })).toBeNull()
    expect(suggestProgression({ ...base, current: [set(100, 8), set(100, 7), set(100, 8)], previous: [] })).toBeNull()
  })
  it('ripetizioni in calo per due sedute allo stesso carico → −1 serie, +1 RIR', () => {
    const before: HistorySession = { date: '2026-11-20', sets: [set(100, 8), set(100, 7), set(100, 7)] }
    const last: HistorySession = { date: '2026-11-27', sets: [set(100, 7), set(100, 7), set(100, 6)] }
    const result = suggestProgression({ ...base, current: [set(100, 6), set(100, 6), set(100, 6)], previous: [last, before] })
    expect(result).toEqual({ kind: 'reduce', setsDelta: -1, rirDelta: 1 })
  })
  it('le serie di riscaldamento non contano', () => {
    const warm: HistorySet = { kind: 'warmup', weightKg: 40, reps: 12, rir: null, done: true }
    expect(suggestProgression({ ...base, current: [warm, set(100, 8), set(100, 8)], previous: [] })).toBeNull()
  })
})

describe('progressedStart', () => {
  it('parte dal carico nuovo se l\'ultima volta lo meritava', () => {
    const last: HistorySession = { date: '2026-11-27', sets: [set(100, 8), set(100, 8), set(100, 8)] }
    expect(progressedStart({ equipment: 'machine', planned, previous: [last] })).toEqual({ weightKg: 105, reps: 6 })
  })
  it('altrimenti null', () => {
    expect(progressedStart({ equipment: 'machine', planned, previous: [] })).toBeNull()
  })
})
