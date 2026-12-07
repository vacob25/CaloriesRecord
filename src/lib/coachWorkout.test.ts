import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/coach-program-fittizio.json'
import { parseCoachProgram, type CoachProgram } from './coachProgram'
import { buildCoachSession, coachMuscles, guessEquipment, matchExercise, parseCoachReps, parseCoachRest, planCoachSession } from './coachWorkout'
import type { Exercise } from './exercises'

const parsed = parseCoachProgram(JSON.stringify(fixture))
if (!parsed.ok) throw new Error(parsed.errors.join('; '))
const program: CoachProgram = parsed.program
const lunedi = program.sessions[0]!
const giovedi = program.sessions[1]!

let counter = 0
const newId = () => `id-${++counter}`

const exercise = (name: string, extra: Partial<Exercise> = {}): Exercise => ({
  key: `c:${name}`, name, catalogName: name, original: null, nameEn: null, nameNeedsReview: false, equipment: 'machine', primaryMuscles: ['quadriceps'], secondaryMuscles: [], notes: '', isHidden: false, isCustom: false, isEdited: false, catalogId: `cat-${name}`, userExerciseId: null, ...extra,
})

describe('parseCoachReps', () => {
  it('legge intervalli e numeri singoli', () => {
    expect(parseCoachReps('6-8')).toEqual({ min: 6, max: 8 })
    expect(parseCoachReps('12–15')).toEqual({ min: 12, max: 15 })
    expect(parseCoachReps('3')).toEqual({ min: 3, max: null })
    expect(parseCoachReps('5-5')).toEqual({ min: 5, max: null })
  })
  it('testi senza numeri o incoerenti → null', () => {
    expect(parseCoachReps('a cedimento')).toBeNull()
    expect(parseCoachReps('8-6')).toBeNull()
    expect(parseCoachReps('0')).toBeNull()
  })
})

describe('parseCoachRest', () => {
  it('minuti, minuti e secondi, intervalli e "a coppia"', () => {
    expect(parseCoachRest('3\'')).toBe(180)
    expect(parseCoachRest('2\'30"')).toBe(150)
    expect(parseCoachRest('2\'30"-3\'')).toBe(150)
    expect(parseCoachRest('1\' a coppia')).toBe(60)
    expect(parseCoachRest('90"')).toBe(90)
    expect(parseCoachRest('1\'15"')).toBe(75)
  })
  it('testo senza tempo → null', () => {
    expect(parseCoachRest('quanto serve')).toBeNull()
  })
})

describe('muscoli e attrezzo', () => {
  it('mappa i gruppi del file in quelli dell\'app', () => {
    expect(coachMuscles('spalle_laterali')).toEqual(['shoulders'])
    expect(coachMuscles('sconosciuto')).toEqual(['quadriceps'])
  })
  it('deduce l\'attrezzo dal nome', () => {
    expect(guessEquipment('Croci ai cavi (altezza spalle)')).toBe('cable')
    expect(guessEquipment('Hack squat')).toBe('machine')
    expect(guessEquipment('Panca piana con manubri')).toBe('dumbbell')
    expect(guessEquipment('Trazioni presa neutra')).toBe('bodyweight')
    expect(guessEquipment('Cosa strana')).toBe('other')
  })
})

describe('planCoachSession', () => {
  it('settimana 1: valori della scheda, nota con RIR, tempo, superserie', () => {
    const planned = planCoachSession(program, lunedi, 1)
    expect(planned.map((item) => [item.name, item.sets, item.repsMin, item.repsMax, item.restSeconds])).toEqual([
      ['Salto di prova', 3, 3, null, 120],
      ['Squat di prova', 3, 6, 8, 180],
      ['Calf di prova', 2, 10, 12, 60],
    ])
    expect(planned[1]!.note).toContain('RIR 3 → 2')
    expect(planned[1]!.note).toContain('Tempo 3-0-X')
    expect(planned[1]!.note).toContain('Discesa lenta 3"')
    expect(planned[1]!.note).toContain('Alternativa: pressa di prova')
    expect(planned[2]!.note).toContain('Superserie A')
  })
  it('settimana 2: la variante cambia il nome del salto', () => {
    expect(planCoachSession(program, lunedi, 2)[0]!.name).toBe('Box di prova')
  })
  it('settimana di scarico: serie ridotte dalle regole del file e salto fissato dalla variante', () => {
    const planned = planCoachSession(program, lunedi, 3)
    expect(planned.map((item) => item.sets)).toEqual([2, 2, 1])
    expect(planned[1]!.note).toContain('Scarico: 3→2 serie')
  })
  it('superserie: la nota indica il compagno', () => {
    expect(planCoachSession(program, giovedi, 1)[0]!.note).toContain('Superserie B con 1b')
  })
})

describe('matchExercise', () => {
  const list = [exercise('Leg extension'), exercise('Hip thrust'), exercise('Nascosto', { isHidden: true })]
  it('uguaglianza esatta senza maiuscole e accenti', () => {
    expect(matchExercise('LEG EXTENSION', list)?.name).toBe('Leg extension')
  })
  it('ignora le note tra parentesi', () => {
    expect(matchExercise('Hip thrust (macchina o bilanciere)', list)?.name).toBe('Hip thrust')
  })
  it('nessuna somiglianza a occhio e niente nascosti', () => {
    expect(matchExercise('Leg extension unilaterale', list)).toBeNull()
    expect(matchExercise('Nascosto', list)).toBeNull()
  })
})

describe('buildCoachSession', () => {
  const planned = planCoachSession(program, lunedi, 1)
  const base = { id: 's1', date: '2026-01-05', now: '2026-01-05T08:00:00.000Z', program, session: lunedi, week: 1, planned }

  it('crea la sessione con nome, nota e serie previste', () => {
    const session = buildCoachSession({ ...base, resolved: planned.map(() => ({ catalogId: null, userExerciseId: 'u1', exercise: null })), last: new Map() }, newId)
    expect(session.planId).toBeNull()
    expect(session.planName).toBe('Blocco di prova · S1')
    expect(session.dayName).toBe('Lunedì · Sotto')
    expect(session.note).toContain('Riscaldamento: Riscaldamento di prova.')
    expect(session.note).toContain('Defaticamento: Defaticamento di prova.')
    expect(session.exercises).toHaveLength(3)
    const squat = session.exercises[1]!
    expect([squat.plannedSets, squat.plannedRepsMin, squat.plannedRepsMax, squat.plannedRestSeconds]).toEqual([3, 6, 8, 180])
    expect(squat.sets.map((set) => [set.number, set.reps, set.weightKg, set.done])).toEqual([[1, 6, null, false], [2, 6, null, false], [3, 6, null, false]])
  })

  it('precompila con l\'ultima volta quando l\'esercizio è riconosciuto', () => {
    const resolved = planned.map((_, index) => ({ catalogId: index === 1 ? 'cat-squat' : null, userExerciseId: index === 1 ? null : `u${index}`, exercise: null }))
    const last = new Map([['c:cat-squat', { date: '2025-12-29', sets: [{ number: 1, kind: 'normal' as const, weightKg: 80, reps: 8 }] }]])
    const squat = buildCoachSession({ ...base, resolved, last }, newId).exercises[1]!
    expect(squat.sets.map((set) => [set.weightKg, set.reps])).toEqual([[80, 8], [80, 8], [80, 8]])
  })

  it('usa attrezzo e muscoli dell\'esercizio dell\'elenco quando c\'è', () => {
    const known = exercise('Squat di prova', { equipment: 'barbell', primaryMuscles: ['glutes'], secondaryMuscles: ['hamstrings'] })
    const resolved = planned.map((_, index) => ({ catalogId: 'x', userExerciseId: null, exercise: index === 1 ? known : null }))
    const squat = buildCoachSession({ ...base, resolved, last: new Map() }, newId).exercises[1]!
    expect([squat.equipment, squat.primaryMuscles, squat.secondaryMuscles]).toEqual(['barbell', ['glutes'], ['hamstrings']])
  })
})

describe('buildCoachSession · legame con il piano (ADR-097)', () => {
  it('porta chiave della scheda, seduta, settimana, superserie e muscolo del piano', () => {
    const planned = planCoachSession(program, lunedi, 2)
    const session = buildCoachSession({ id: 's2', date: '2026-01-12', now: '2026-01-12T08:00:00.000Z', program, session: lunedi, week: 2, planned, resolved: planned.map(() => ({ catalogId: null, userExerciseId: 'u', exercise: null })), last: new Map() }, newId)
    expect([session.status, session.planKey, session.planSessionId, session.weekIndex, session.lastActivityAt, session.pauses]).toEqual(['active', 'blocco-di-prova', 'lunedi', 2, '2026-01-12T08:00:00.000Z', []])
    expect(session.exercises.map((e) => [e.planExerciseId, e.planMuscle, e.supersetGroup])).toEqual([['salto', 'salti', null], ['squat', 'gambe', null], ['calf', 'gambe', 'A']])
  })
})

describe('planCoachSession con partita dura', () => {
  it('senza regola il piano non cambia', () => {
    const base = planCoachSession(program, lunedi, 1)
    expect(planCoachSession(program, lunedi, 1, null)).toEqual(base)
    expect(planCoachSession(program, lunedi, 1, 'inesistente')).toEqual(base)
  })
  it('sposta il RIR e cambia le serie solo sugli esercizi della regola, con il motivo nella nota', () => {
    const rule = program.matchRules[0]!
    const base = planCoachSession(program, lunedi, 1)
    const hard = planCoachSession(program, lunedi, 1, rule.id)
    const index = lunedi.exercises.findIndex((item) => item.id === 'squat')
    expect(hard[index]!.note).toContain(rule.hardLabel)
    expect(hard[index]!.note).not.toEqual(base[index]!.note)
    expect(hard[index]!.sets).toBe(base[index]!.sets)
    const jump = lunedi.exercises.findIndex((item) => item.id === 'salto')
    expect(hard[jump]!.sets).toBe(2)
    expect(hard[jump]!.note).toContain('serie')
    lunedi.exercises.forEach((item, position) => {
      if (item.id !== 'squat' && item.id !== 'salto') expect(hard[position]).toEqual(base[position])
    })
  })
  it('la regola di un\'altra seduta è ignorata', () => {
    expect(planCoachSession(program, giovedi, 1, program.matchRules[0]!.id)).toEqual(planCoachSession(program, giovedi, 1))
  })
})
