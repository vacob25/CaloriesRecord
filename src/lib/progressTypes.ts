/** Il minimo che i segnali leggono di un check-in (evita di legare `lib/` al livello dati). */
export interface StoredCheckinLike {
  week: number
  values: { sleepHours: number | null; fatigue: number | null }
}
