import { z } from 'zod'

import { AUTO_CLOSE_AFTER_HOURS } from './autoClose'
import { EQUIPMENT_KEYS, type EquipmentKey } from './exercises'
import { KG_STEP } from './progression'

// Impostazioni della modalità Palestra (Gym V2 prompt 7, ADR-102). Sono preferenze del telefono (localStorage), non dati del
// coach: nessun numero del piano vive qui. Valori sconosciuti o corrotti tornano al predefinito, campo per campo.

/** Scelte offerte per la chiusura automatica: il predefinito resta quello di ADR-099. */
export const AUTO_CLOSE_CHOICES = [2, 3, 4, 6] as const
/** Di quanto allunga il recupero il pulsante "+". */
export const REST_EXTEND_CHOICES = [15, 30, 60] as const
/** Gradini del carico tra cui scegliere, in kg. */
export const KG_STEP_CHOICES = [0.5, 1, 1.25, 2, 2.5, 4, 5] as const

export type AnimationMode = 'system' | 'off'

export interface GymSettings {
  autoCloseHours: number
  restExtendSeconds: number
  sound: boolean
  vibration: boolean
  animations: AnimationMode
  /** Solo le eccezioni: un attrezzo assente usa KG_STEP. */
  kgStep: Partial<Record<EquipmentKey, number>>
}

export const DEFAULT_GYM_SETTINGS: GymSettings = {
  autoCloseHours: AUTO_CLOSE_AFTER_HOURS,
  restExtendSeconds: 30,
  sound: true,
  vibration: true,
  animations: 'system',
  kgStep: {},
}

const oneOf = <T extends number>(choices: readonly T[]) => z.number().refine((value): value is T => (choices as readonly number[]).includes(value))

/** Legge un valore salvato (qualunque cosa sia) e restituisce impostazioni sempre valide. */
export function parseGymSettings(raw: unknown): GymSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const pick = <T>(schema: z.ZodType<T>, value: unknown, fallback: T): T => {
    const result = schema.safeParse(value)
    return result.success ? result.data : fallback
  }
  const steps: Partial<Record<EquipmentKey, number>> = {}
  const rawSteps = typeof source.kgStep === 'object' && source.kgStep !== null ? (source.kgStep as Record<string, unknown>) : {}
  for (const key of EQUIPMENT_KEYS) {
    const value = pick(oneOf(KG_STEP_CHOICES), rawSteps[key], null as number | null)
    if (value !== null && value !== KG_STEP[key]) steps[key] = value
  }
  return {
    autoCloseHours: pick(oneOf(AUTO_CLOSE_CHOICES), source.autoCloseHours, DEFAULT_GYM_SETTINGS.autoCloseHours),
    restExtendSeconds: pick(oneOf(REST_EXTEND_CHOICES), source.restExtendSeconds, DEFAULT_GYM_SETTINGS.restExtendSeconds),
    sound: pick(z.boolean(), source.sound, DEFAULT_GYM_SETTINGS.sound),
    vibration: pick(z.boolean(), source.vibration, DEFAULT_GYM_SETTINGS.vibration),
    animations: pick(z.enum(['system', 'off']), source.animations, DEFAULT_GYM_SETTINGS.animations),
    kgStep: steps,
  }
}

/** Il gradino del carico per un attrezzo: la scelta dell'utente o il predefinito dell'app. */
export const kgStepFor = (settings: Pick<GymSettings, 'kgStep'>, equipment: EquipmentKey): number => settings.kgStep[equipment] ?? KG_STEP[equipment]

/** Tutti i gradini, pronti per la progressione. */
export const kgSteps = (settings: Pick<GymSettings, 'kgStep'>): Record<EquipmentKey, number> =>
  Object.fromEntries(EQUIPMENT_KEYS.map((key) => [key, kgStepFor(settings, key)])) as Record<EquipmentKey, number>

/** Animazioni spente se lo chiede l'utente o il sistema ("riduci movimento"). */
export const animationsOff = (settings: Pick<GymSettings, 'animations'>, systemReduced: boolean): boolean => settings.animations === 'off' || systemReduced
