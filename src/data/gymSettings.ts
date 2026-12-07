import { useSyncExternalStore } from 'react'

import { DEFAULT_GYM_SETTINGS, parseGymSettings, type GymSettings } from '../lib/gymSettings'

// Impostazioni della palestra salvate sul telefono (ADR-102). La chiave inizia con "caloriesrecord." quindi l'uscita dall'account
// la cancella (lib/auth.ts, USER_STORAGE_PREFIXES). Si leggono anche fuori da React (bip, animazioni) con `getGymSettings`.

const STORAGE_KEY = 'caloriesrecord.gymSettings'
const listeners = new Set<() => void>()
let cached: GymSettings | null = null

function load(): GymSettings {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    return parseGymSettings(raw ? (JSON.parse(raw) as unknown) : {})
  } catch {
    return DEFAULT_GYM_SETTINGS
  }
}

export function getGymSettings(): GymSettings {
  cached ??= load()
  return cached
}

export function updateGymSettings(patch: Partial<GymSettings>): void {
  cached = parseGymSettings({ ...getGymSettings(), ...patch })
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(cached))
  } catch {
    // Senza archivio locale la scelta vale fino alla chiusura dell'app.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return
    cached = null
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useGymSettings(): GymSettings {
  return useSyncExternalStore(subscribe, getGymSettings, () => DEFAULT_GYM_SETTINGS)
}
