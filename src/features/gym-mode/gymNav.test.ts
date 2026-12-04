import { describe, expect, it } from 'vitest'

import { entryDuration, GYM_ENTRY_MS, GYM_ENTRY_SHORT_MS } from './gymTransition'
import { activeGymTab, showGymNav } from './gymNav'

describe('activeGymTab / showGymNav', () => {
  it('le quattro schede di primo livello', () => {
    expect(activeGymTab('/palestra')?.label).toBe('Home')
    expect(activeGymTab('/palestra/progressi')?.label).toBe('Progressi')
    expect(activeGymTab('/palestra/scheda-coach')?.label).toBe('Scheda')
    expect(activeGymTab('/palestra/allenamenti/')?.label).toBe('Storico')
  })
  it('le sotto-schermate non hanno la barra', () => {
    for (const path of ['/palestra/allenamento/abc', '/palestra/allenamento/nuovo', '/palestra/scheda-coach/xyz', '/palestra/esercizi', '/palestra/schede/1']) {
      expect(activeGymTab(path)).toBeNull()
      expect(showGymNav(path)).toBe(false)
    }
  })
})

describe('entryDuration', () => {
  it('prima entrata: lunga', () => expect(entryDuration(1_000_000, null)).toBe(GYM_ENTRY_MS))
  it('rientro entro 60 secondi: breve', () => expect(entryDuration(1_059_999, 1_000_000)).toBe(GYM_ENTRY_SHORT_MS))
  it('rientro dopo 60 secondi: lunga', () => expect(entryDuration(1_060_000, 1_000_000)).toBe(GYM_ENTRY_MS))
  it('orologio indietro: lunga', () => expect(entryDuration(900_000, 1_000_000)).toBe(GYM_ENTRY_MS))
})
