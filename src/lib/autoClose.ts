import { laterOf, type Pause, type SessionStatus } from './workoutSession'

// Chiusura automatica dell'allenamento dimenticato (Gym V2, ADR-099): dopo 3 ore senza attività l'allenamento si chiude da solo
// come BOZZA da confermare. Si chiude all'ora dell'ultima attività (non a "adesso"): durata e orari restano veri.

/** Ore di inattività dopo cui un allenamento aperto si considera dimenticato. */
export const AUTO_CLOSE_AFTER_HOURS = 3
export const AUTO_CLOSE_AFTER_MS = AUTO_CLOSE_AFTER_HOURS * 3600 * 1000

/** Aperto (in corso o in pausa) e fermo da almeno `hours` ore (predefinito 3, cambiabile nelle impostazioni). Orari non validi o nel futuro non chiudono mai. */
export function isForgotten(session: { status: SessionStatus; lastActivityAt: string }, now: string, hours: number = AUTO_CLOSE_AFTER_HOURS): boolean {
  if (session.status !== 'active' && session.status !== 'paused') return false
  const last = Date.parse(session.lastActivityAt)
  const current = Date.parse(now)
  if (Number.isNaN(last) || Number.isNaN(current)) return false
  return current - last >= hours * 3600 * 1000
}

/**
 * Cosa scrivere per chiudere: fine = ultima attività, stato bozza, pause tagliate a quell'istante (una pausa in corso si chiude lì,
 * una iniziata dopo si scarta). Mai una fine prima dell'inizio.
 */
export function autoCloseFields(session: { startedAt: string; lastActivityAt: string; pauses: readonly Pause[] }): { endedAt: string; status: 'auto_closed_draft'; pauses: Pause[] } {
  const endedAt = laterOf(session.startedAt, session.lastActivityAt)
  const end = Date.parse(endedAt)
  const pauses = session.pauses
    .filter((pause) => Date.parse(pause.from) < end)
    .map((pause) => (pause.to === null || Date.parse(pause.to) > end ? { ...pause, to: endedAt } : pause))
  return { endedAt, status: 'auto_closed_draft', pauses }
}
