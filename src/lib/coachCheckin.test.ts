import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/coach-program-fittizio.json'
import { asksWaist, averageWeekWeight, EMPTY_FORM, formatCheckinText, formFromValues, measurementDay, validateCheckin, type CheckinForm, type CheckinValues } from './coachCheckin'
import { coachProgramSchema, parseCoachProgram } from './coachProgram'

// Scheda inventata (regola 9).
const program = coachProgramSchema.parse(fixture)
const form = (patch: Partial<CheckinForm>): CheckinForm => ({ ...EMPTY_FORM, ...patch })
const log = (date: string, kg: number) => ({ date, kg })

describe('peso medio della settimana (dalle pesate di Peso)', () => {
  const logs = [log('2026-01-04', 70), log('2026-01-05', 71), log('2026-01-07', 72), log('2026-01-09', 73), log('2026-01-11', 74), log('2026-01-12', 90)]

  it('media delle ultime 3 pesate della settimana, a 1 decimale', () => {
    expect(averageWeekWeight(logs, '2026-01-05', '2026-01-11')).toEqual({ kg: 73, count: 3 })
  })

  it('con meno di 3 pesate usa quelle che ci sono; senza pesate null', () => {
    expect(averageWeekWeight([log('2026-01-06', 70.4), log('2026-01-07', 70.5)], '2026-01-05', '2026-01-11')).toEqual({ kg: 70.5, count: 2 })
    expect(averageWeekWeight(logs, '2026-02-01', '2026-02-07')).toBeNull()
  })

  it('i giorni di bordo contano, quelli fuori no', () => {
    expect(averageWeekWeight([log('2026-01-05', 70), log('2026-01-11', 71), log('2026-01-12', 99)], '2026-01-05', '2026-01-11')).toEqual({ kg: 70.5, count: 2 })
  })
})

describe('controllo del modulo', () => {
  it('modulo vuoto: non si salva', () => {
    expect(validateCheckin(EMPTY_FORM, false)).toEqual({ ok: false, errors: { avgWeight: 'Compila almeno un campo.' } })
  })

  it('accetta virgola e punto, taglia gli spazi', () => {
    const result = validateCheckin(form({ avgWeight: '72,46', energy: '4', sleepHours: '7.5', sleepQuality: '3', painWhere: '  polso ', painLevel: '2', performance: 'up', fatigue: '6', note: ' ok ' }), false)
    expect(result).toEqual({
      ok: true,
      waistCm: null,
      values: { avgWeightKg: 72.5, energy: 4, sleepHours: 7.5, sleepQuality: 3, painWhere: 'polso', painLevel: 2, performance: 'up', fatigue: 6, note: 'ok' },
    })
  })

  it('compilare solo una parte va bene', () => {
    expect(validateCheckin(form({ energy: '3' }), false)).toMatchObject({ ok: true, values: { energy: 3, avgWeightKg: null, performance: null } })
  })

  it('limiti: energia 1-5, dolore 0-10, fatica 1-10, qualità 1-5, interi', () => {
    const bad = validateCheckin(form({ energy: '6', painLevel: '11', fatigue: '0', sleepQuality: '2,5' }), false)
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(['energy', 'fatigue', 'painLevel', 'sleepQuality'])
    expect(validateCheckin(form({ painLevel: '0' }), false)).toMatchObject({ ok: true, values: { painLevel: 0 } })
  })

  it('peso, sonno e testi fuori misura', () => {
    expect(validateCheckin(form({ avgWeight: '10' }), false)).toMatchObject({ ok: false, errors: { avgWeight: expect.stringContaining('Peso medio') } })
    expect(validateCheckin(form({ sleepHours: '25' }), false).ok).toBe(false)
    expect(validateCheckin(form({ note: 'x'.repeat(501) }), false).ok).toBe(false)
    expect(validateCheckin(form({ performance: 'su' }), false).ok).toBe(false)
  })

  it('la vita si controlla solo se la settimana la chiede', () => {
    expect(validateCheckin(form({ energy: '3', waist: 'abc' }), false)).toMatchObject({ ok: true, waistCm: null })
    expect(validateCheckin(form({ energy: '3', waist: 'abc' }), true).ok).toBe(false)
    expect(validateCheckin(form({ waist: '81,5' }), true)).toMatchObject({ ok: true, waistCm: 81.5 })
    expect(validateCheckin(form({ waist: '5' }), true).ok).toBe(false)
  })

  it('la vita da sola basta per salvare', () => {
    expect(validateCheckin(form({ waist: '80' }), true)).toMatchObject({ ok: true, waistCm: 80 })
  })
})

describe('dal salvato al modulo', () => {
  const values: CheckinValues = { avgWeightKg: 72.5, energy: 4, sleepHours: 7.5, sleepQuality: null, painWhere: 'polso', painLevel: 0, performance: 'down', fatigue: 7, note: '' }

  it('torna uguale (virgola italiana)', () => {
    const back = formFromValues(values, 81.2)
    expect(back).toMatchObject({ avgWeight: '72,5', energy: '4', sleepHours: '7,5', sleepQuality: '', painLevel: '0', performance: 'down', waist: '81,2' })
    expect(validateCheckin(back, true)).toMatchObject({ ok: true, values, waistCm: 81.2 })
  })

  it('senza check-in salvato resta solo la vita', () => {
    expect(formFromValues(null, 80)).toEqual({ ...EMPTY_FORM, waist: '80' })
  })
})

describe('testo per WhatsApp', () => {
  it('tutti i campi', () => {
    const values: CheckinValues = { avgWeightKg: 72.5, energy: 4, sleepHours: 7.5, sleepQuality: 3, painWhere: 'polso', painLevel: 2, performance: 'up', fatigue: 6, note: 'Partita sabato' }
    expect(formatCheckinText(program, 2, values, 81.5)).toBe(
      [
        'Check-in S2 · Blocco di prova',
        '12 gen – 18 gen',
        'Peso medio: 72,5 kg',
        'Vita: 81,5 cm',
        'Energia: 4/5',
        'Sonno: 7,5 h · qualità 3/5',
        'Dolore: 2/10 (polso)',
        'Performance: ↑',
        'Fatica sedute: 6/10',
        'Note: Partita sabato',
      ].join('\n'),
    )
  })

  it('solo i campi compilati; dolore 0 si scrive; niente nome dell’atleta', () => {
    const values: CheckinValues = { avgWeightKg: null, energy: 5, sleepHours: null, sleepQuality: null, painWhere: '', painLevel: 0, performance: 'same', fatigue: null, note: '' }
    const text = formatCheckinText(program, 1, values, null)
    expect(text).toBe('Check-in S1 · Blocco di prova\n5 gen – 11 gen\nEnergia: 5/5\nDolore: 0/10\nPerformance: =')
    expect(text).not.toContain(program.athlete)
  })

  it('dolore con la sola zona e sonno con le sole ore', () => {
    const values: CheckinValues = { avgWeightKg: null, energy: null, sleepHours: 6, sleepQuality: null, painWhere: 'schiena', painLevel: null, performance: null, fatigue: null, note: '' }
    expect(formatCheckinText(program, 3, values, null)).toContain('Sonno: 6 h\nDolore: (schiena)')
  })
})

describe('settimane con la vita e giorno della misura', () => {
  it('le settimane le dice il file', () => {
    expect(asksWaist(program, 2)).toBe(true)
    expect(asksWaist(program, 1)).toBe(false)
  })

  it('oggi se cade nella settimana, altrimenti il bordo più vicino', () => {
    expect(measurementDay('2026-01-14', '2026-01-12', '2026-01-18')).toBe('2026-01-14')
    expect(measurementDay('2026-01-19', '2026-01-12', '2026-01-18')).toBe('2026-01-18')
    expect(measurementDay('2026-01-01', '2026-01-12', '2026-01-18')).toBe('2026-01-12')
  })
})

describe('video e vita nel file della scheda', () => {
  it('rifiuta video con id ripetuto, in settimane fuori dal blocco, e vita fuori dal blocco', () => {
    const broken = structuredClone(program)
    broken.checkin.videoTasks[1]!.id = broken.checkin.videoTasks[0]!.id
    broken.checkin.videoTasks[0]!.week = 9
    broken.checkin.waistWeeks = [9]
    const result = parseCoachProgram(JSON.stringify(broken))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      const text = result.errors.join('\n')
      expect(text).toContain('video con id ripetuto')
      expect(text).toContain('fuori dal blocco')
    }
  })

  it('un file vecchio, senza vita né video, resta valido', () => {
    const old = structuredClone(fixture) as Record<string, unknown>
    const checkin = { ...(old.checkin as Record<string, unknown>) }
    delete checkin.waistWeeks
    delete checkin.videoTasks
    delete checkin.videoNote
    expect(parseCoachProgram(JSON.stringify({ ...old, checkin })).ok).toBe(true)
  })
})
