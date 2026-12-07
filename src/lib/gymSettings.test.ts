import { describe, expect, it } from 'vitest'

import { animationsOff, DEFAULT_GYM_SETTINGS, kgStepFor, kgSteps, parseGymSettings } from './gymSettings'
import { KG_STEP } from './progression'

describe('parseGymSettings', () => {
  it('niente salvato → predefiniti (3 ore come ADR-099, +30 s, suono e vibrazione sì)', () => {
    expect(parseGymSettings(undefined)).toEqual(DEFAULT_GYM_SETTINGS)
    expect(parseGymSettings('rotto')).toEqual(DEFAULT_GYM_SETTINGS)
    expect(DEFAULT_GYM_SETTINGS).toMatchObject({ autoCloseHours: 3, restExtendSeconds: 30, sound: true, vibration: true, animations: 'system' })
  })

  it('tiene i valori validi e scarta campo per campo quelli fuori dalle scelte', () => {
    const parsed = parseGymSettings({ autoCloseHours: 6, restExtendSeconds: 45, sound: false, vibration: 'no', animations: 'off' })
    expect(parsed).toMatchObject({ autoCloseHours: 6, restExtendSeconds: 30, sound: false, vibration: true, animations: 'off' })
    expect(parseGymSettings({ autoCloseHours: 0 }).autoCloseHours).toBe(3)
    expect(parseGymSettings({ autoCloseHours: '4' }).autoCloseHours).toBe(3)
  })

  it('gradini: salva solo le eccezioni valide, attrezzi sconosciuti ignorati', () => {
    const parsed = parseGymSettings({ kgStep: { dumbbell: 1, machine: 5, barbell: 3, rocket: 1 } })
    expect(parsed.kgStep).toEqual({ dumbbell: 1 })
  })
})

describe('gradino del carico', () => {
  it('scelta dell’utente o predefinito dell’app', () => {
    const settings = parseGymSettings({ kgStep: { dumbbell: 1 } })
    expect(kgStepFor(settings, 'dumbbell')).toBe(1)
    expect(kgStepFor(settings, 'barbell')).toBe(KG_STEP.barbell)
    expect(kgSteps(settings)).toEqual({ ...KG_STEP, dumbbell: 1 })
  })
})

describe('animationsOff', () => {
  it('spente se lo chiede l’utente o il sistema', () => {
    expect(animationsOff({ animations: 'system' }, false)).toBe(false)
    expect(animationsOff({ animations: 'system' }, true)).toBe(true)
    expect(animationsOff({ animations: 'off' }, false)).toBe(true)
  })
})
