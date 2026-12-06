import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { closeForgottenSessions } from '../../data/workoutSessions'

/**
 * Controlla gli allenamenti dimenticati (3 ore senza attività → bozza da confermare, ADR-099): all'avvio, quando l'app torna in
 * primo piano e all'apertura della modalità Palestra (il componente si monta lì). Idempotente: ripeterlo non cambia nulla.
 * Un errore non disturba: il controllo riparte al prossimo evento.
 */
export function useAutoClose(): void {
  const client = useQueryClient()
  useEffect(() => {
    let running = false
    const check = async () => {
      if (running) return
      running = true
      try {
        const closed = await closeForgottenSessions(new Date().toISOString())
        if (closed > 0) await client.invalidateQueries({ queryKey: ['workout_sessions'] })
      } catch {
        // Rete assente o sessione scaduta: riprova al prossimo evento.
      } finally {
        running = false
      }
    }
    void check()
    const onVisible = () => document.visibilityState === 'visible' && void check()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [client])
}
