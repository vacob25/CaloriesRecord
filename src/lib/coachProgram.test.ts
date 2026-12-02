import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/coach-program-fittizio.json'
import {
  blockProgress,
  coachProgramSchema,
  defaultWeekNumber,
  effectiveExercise,
  groupBySuperset,
  isoWeekday,
  nextWorkout,
  parseCoachProgram,
  searchProgram,
  sessionVolume,
  volumeMismatches,
  weeklyVolume,
  weekOn,
  type CoachProgram,
} from './coachProgram'

// Scheda inventata (regola 9): la scheda vera non sta nel repo (ADR-093).
const program: CoachProgram = coachProgramSchema.parse(fixture)
const clone = (): CoachProgram => structuredClone(program)
const exercise = (id: string) => {
  const found = program.sessions.flatMap((session) => session.exercises).find((item) => item.id === id)
  if (!found) throw new Error(id)
  return found
}

describe('import della scheda', () => {
  it('accetta il file valido', () => {
    expect(parseCoachProgram(JSON.stringify(fixture))).toMatchObject({ ok: true })
  })

  it('rifiuta un testo che non è JSON', () => {
    expect(parseCoachProgram('{non json')).toEqual({ ok: false, errors: ['Il file non è un JSON valido.'] })
  })

  it('rifiuta muscoli sconosciuti, settimane fuori ordine e superserie incoerenti', () => {
    const broken = clone()
    broken.sessions[0]!.exercises[1]!.muscle = 'polpacci'
    broken.weeks[1]!.number = 5
    broken.sessions[0]!.exercises[2]!.superset = undefined
    const result = parseCoachProgram(JSON.stringify(broken))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.join('\n')).toContain('muscolo sconosciuto "polpacci"')
      expect(result.errors.join('\n')).toContain('la settimana 2 ha numero 5')
      expect(result.errors.join('\n')).toContain('3a: lettera e superserie non coincidono')
    }
  })

  it('rifiuta un formato diverso', () => {
    expect(parseCoachProgram(JSON.stringify({ ...fixture, format: 2 })).ok).toBe(false)
  })
})

describe('settimane e date', () => {
  it('settimana del giorno, ai bordi compresi', () => {
    expect(weekOn(program, '2026-01-05')?.number).toBe(1)
    expect(weekOn(program, '2026-01-11')?.number).toBe(1)
    expect(weekOn(program, '2026-01-12')?.number).toBe(2)
    expect(weekOn(program, '2026-01-04')).toBeNull()
    expect(weekOn(program, '2026-01-26')).toBeNull()
  })

  it('settimana di partenza: oggi, poi la prima prima del blocco e l’ultima dopo', () => {
    expect(defaultWeekNumber(program, '2026-01-20')).toBe(3)
    expect(defaultWeekNumber(program, '2025-12-01')).toBe(1)
    expect(defaultWeekNumber(program, '2026-03-01')).toBe(3)
  })

  it('avanzamento del blocco a giorni (21 giorni)', () => {
    expect(blockProgress(program, '2026-01-04')).toEqual({ status: 'before', dayNumber: 0, totalDays: 21, fraction: 0 })
    expect(blockProgress(program, '2026-01-05')).toMatchObject({ status: 'running', dayNumber: 1, totalDays: 21 })
    expect(blockProgress(program, '2026-01-25')).toMatchObject({ status: 'running', dayNumber: 21, fraction: 1 })
    expect(blockProgress(program, '2026-01-26')).toMatchObject({ status: 'after', fraction: 1 })
  })

  it('giorno della settimana ISO (lunedì = 1, domenica = 7)', () => {
    expect(isoWeekday('2026-01-05')).toBe(1)
    expect(isoWeekday('2026-01-11')).toBe(7)
    // Cambio dell'ora legale: il giorno resta giusto.
    expect(isoWeekday('2026-03-29')).toBe(7)
  })

  it('prossimo allenamento: oggi se è giorno di seduta, poi il successivo, null a blocco finito', () => {
    expect(nextWorkout(program, '2026-01-05')).toMatchObject({ date: '2026-01-05', session: { id: 'lunedi' }, week: { number: 1 } })
    expect(nextWorkout(program, '2026-01-06')).toMatchObject({ date: '2026-01-08', session: { id: 'giovedi' } })
    expect(nextWorkout(program, '2026-01-09')).toMatchObject({ date: '2026-01-12', week: { number: 2 } })
    expect(nextWorkout(program, '2025-12-20')).toMatchObject({ date: '2026-01-05' })
    expect(nextWorkout(program, '2026-01-23')).toBeNull()
  })
})

describe('esercizio nella settimana scelta', () => {
  it('settimana normale: valori della scheda, RIR della settimana a fianco', () => {
    expect(effectiveExercise(program, exercise('squat'), 1)).toMatchObject({ name: 'Squat di prova', sets: 3, reps: '6-8', rir: '3 → 2', weekRir: '3', deloaded: false, fromVariant: false })
    expect(effectiveExercise(program, exercise('calf'), 1)).toMatchObject({ rir: '2', weekRir: '2-3' })
  })

  it('i salti non hanno RIR della settimana', () => {
    expect(effectiveExercise(program, exercise('salto'), 1).weekRir).toBeNull()
  })

  it('variante della settimana: cambia nome, serie e ripetizioni', () => {
    expect(effectiveExercise(program, exercise('salto'), 2)).toMatchObject({ name: 'Box di prova', sets: 3, reps: '3', fromVariant: true })
  })

  it('scarico: 3-4 serie → 2, 2 serie → 1, 1 serie resta 1; il RIR scritto non cambia', () => {
    expect(effectiveExercise(program, exercise('squat'), 3)).toMatchObject({ sets: 2, baseSets: 3, deloaded: true, rir: '3 → 2', weekRir: '3-4' })
    expect(effectiveExercise(program, exercise('calf'), 3)).toMatchObject({ sets: 1, deloaded: true })
    expect(effectiveExercise(program, exercise('croci'), 3)).toMatchObject({ sets: 1, deloaded: false })
  })

  it('scarico: le serie fissate da una variante vincono sulla regola', () => {
    expect(effectiveExercise(program, exercise('salto'), 3)).toMatchObject({ name: 'Salto di prova', sets: 2, deloaded: false, fromVariant: true })
  })

  it('superserie raggruppate nell’ordine, anche con serie diverse', () => {
    const items = program.sessions[1]!.exercises.map((item) => effectiveExercise(program, item, 1))
    const groups = groupBySuperset(items)
    expect(groups).toHaveLength(1)
    expect(groups[0]!.map((item) => item.sets)).toEqual([3, 1])
    expect(groupBySuperset(program.sessions[0]!.exercises.map((item) => ({ exercise: item }))).map((group) => group.length)).toEqual([1, 1, 1])
  })
})

describe('volume', () => {
  it('somma per seduta e per settimana come scritto', () => {
    expect(sessionVolume(program, program.sessions[0]!)).toEqual({ salti: 3, gambe: 5 })
    expect(weeklyVolume(program)).toEqual({ salti: 3, gambe: 5, petto: 4 })
    expect(volumeMismatches(program)).toEqual([])
  })

  it('volume nella settimana di scarico', () => {
    expect(weeklyVolume(program, 3)).toEqual({ salti: 2, gambe: 3, petto: 3 })
  })

  it('segnala dove la scheda e la somma degli esercizi non coincidono', () => {
    const broken = clone()
    broken.weeklyTargets[1]!.sets = 6
    broken.sessions[0]!.volume[1]!.sets = 4
    expect(volumeMismatches(broken)).toEqual([
      { where: 'Lunedì', muscle: 'gambe', declared: 4, computed: 5 },
      { where: 'settimana', muscle: 'petto', declared: 6, computed: 4 },
    ])
  })
})

describe('ricerca', () => {
  it('trova negli esercizi (nome, alternativa, note) senza badare ad accenti e maiuscole', () => {
    expect(searchProgram(program, 'PRESSA').map((hit) => hit.exerciseId)).toEqual(['squat'])
    expect(searchProgram(program, 'nota squat')).toMatchObject([{ kind: 'exercise', where: 'Lunedì · 2', snippet: 'Nota dello squat.' }])
    expect(searchProgram(program, 'box').map((hit) => hit.exerciseId)).toContain('salto')
  })

  it('trova nella guida e nelle note', () => {
    expect(searchProgram(program, 'zavorra')).toMatchObject([{ kind: 'guide', where: 'Panoramica' }])
    expect(searchProgram(program, 'dolore')).toMatchObject([{ where: 'Guida · Sicurezza' }])
  })

  it('ricerca vuota o senza risultati', () => {
    expect(searchProgram(program, '  ')).toEqual([])
    expect(searchProgram(program, 'inesistente')).toEqual([])
  })
})
