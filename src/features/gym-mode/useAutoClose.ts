import { useActiveSession } from '../../data/queries'

/**
 * Controlla gli allenamenti dimenticati (fermi da 3 ore o dalla soglia scelta nelle impostazioni → bozza da confermare,
 * ADR-099/102): all'avvio, quando l'app torna in primo piano e all'apertura della modalità Palestra (il componente si monta lì).
 * Il controllo vive nella lettura dell'allenamento aperto (`useActiveSession`), così all'apertura c'è una richiesta sola:
 * qui basta tenerla montata. Idempotente; un errore di rete riprova al prossimo ritorno nell'app.
 */
export function useAutoClose(): void {
  useActiveSession()
}
