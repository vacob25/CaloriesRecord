import { describe, expect, it } from 'vitest'

import { AUTO_CLOSE_AFTER_MS, autoCloseFields, isForgotten } from './autoClose'

describe('isForgotten', () => {
  const last = '2026-12-06T10:00:00.000Z'
  it('chiude solo dopo 3 ore esatte', () => {
    expect(isForgotten({ status: 'active', lastActivityAt: last }, '2026-12-06T12:59:59.000Z')).toBe(false)
    expect(isForgotten({ status: 'active', lastActivityAt: last }, '2026-12-06T13:00:00.000Z')).toBe(true)
    expect(AUTO_CLOSE_AFTER_MS).toBe(10_800_000)
  })
  it('vale anche in pausa; mai per stati già chiusi', () => {
    expect(isForgotten({ status: 'paused', lastActivityAt: last }, '2026-12-07T10:00:00.000Z')).toBe(true)
    for (const status of ['completed', 'auto_closed_draft', 'discarded', 'planned'] as const) expect(isForgotten({ status, lastActivityAt: last }, '2026-12-07T10:00:00.000Z')).toBe(false)
  })
  it('orari non validi o nel futuro non chiudono', () => {
    expect(isForgotten({ status: 'active', lastActivityAt: 'boh' }, '2026-12-07T10:00:00.000Z')).toBe(false)
    expect(isForgotten({ status: 'active', lastActivityAt: '2026-12-08T10:00:00.000Z' }, '2026-12-07T10:00:00.000Z')).toBe(false)
  })
})

describe('autoCloseFields', () => {
  it('finisce all\'ultima attività, non adesso', () => {
    const result = autoCloseFields({ startedAt: '2026-12-06T09:00:00.000Z', lastActivityAt: '2026-12-06T10:30:00.000Z', pauses: [] })
    expect(result).toEqual({ endedAt: '2026-12-06T10:30:00.000Z', status: 'auto_closed_draft', pauses: [] })
  })
  it('chiude la pausa in corso e scarta quelle dopo la fine', () => {
    const result = autoCloseFields({
      startedAt: '2026-12-06T09:00:00.000Z',
      lastActivityAt: '2026-12-06T10:30:00.000Z',
      pauses: [{ from: '2026-12-06T09:20:00.000Z', to: '2026-12-06T09:30:00.000Z' }, { from: '2026-12-06T10:00:00.000Z', to: null }, { from: '2026-12-06T11:00:00.000Z', to: null }],
    })
    expect(result.pauses).toEqual([{ from: '2026-12-06T09:20:00.000Z', to: '2026-12-06T09:30:00.000Z' }, { from: '2026-12-06T10:00:00.000Z', to: '2026-12-06T10:30:00.000Z' }])
  })
  it('la fine non precede mai l\'inizio', () => {
    expect(autoCloseFields({ startedAt: '2026-12-06T09:00:00.000Z', lastActivityAt: '2026-12-06T08:00:00.000Z', pauses: [] }).endedAt).toBe('2026-12-06T09:00:00.000Z')
  })
})

describe('soglia dalle impostazioni', () => {
  it('con 2 ore chiude prima, con 6 aspetta', () => {
    const session = { status: 'active' as const, lastActivityAt: '2026-12-06T10:00:00.000Z' }
    expect(isForgotten(session, '2026-12-06T12:00:00.000Z', 2)).toBe(true)
    expect(isForgotten(session, '2026-12-06T12:00:00.000Z')).toBe(false)
    expect(isForgotten(session, '2026-12-06T15:59:59.000Z', 6)).toBe(false)
    expect(isForgotten(session, '2026-12-06T16:00:00.000Z', 6)).toBe(true)
  })
})
