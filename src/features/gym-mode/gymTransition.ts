import { getGymSettings } from '../../data/gymSettings'
import { animationsOff } from '../../lib/gymSettings'

// Animazione d'ingresso e di uscita dalla modalità Palestra (ADR-096). Usa le View Transitions del browser: il vecchio schermo
// resta visibile mentre un cerchio scopre il nuovo. Dove non ci sono (Safari prima della 18) il cambio è istantaneo e restano
// solo l'ingresso a cascata dei contenuti. Gli stili sono in `styles/index.css` (`html[data-gym-vt]`).

export const GYM_ENTRY_MS = 600
export const GYM_ENTRY_SHORT_MS = 250
/** Se si rientra entro questo tempo dall'uscita, l'animazione è la versione breve. */
export const GYM_SHORT_WINDOW_MS = 60_000

/** Durata dell'ingresso: breve se l'ultima uscita è di meno di un minuto fa. */
export function entryDuration(now: number, leftAt: number | null): number {
  if (leftAt === null) return GYM_ENTRY_MS
  const elapsed = now - leftAt
  return elapsed >= 0 && elapsed < GYM_SHORT_WINDOW_MS ? GYM_ENTRY_SHORT_MS : GYM_ENTRY_MS
}

let leftAt: number | null = null
export const markGymLeft = (now = Date.now()): void => {
  leftAt = now
}

export interface Point {
  x: number
  y: number
}

/** Punto di partenza dell'onda: il centro dell'elemento toccato (l'icona Palestra, la mini-barra). */
export const centerOf = (element: Element): Point => {
  const box = element.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

/**
 * Da chiamare subito prima del `navigate` con `viewTransition`: scrive origine, raggio e durata che il CSS legge, e li toglie
 * a transizione finita (così le altre navigazioni non sono toccate). Con "riduci movimento" resta una dissolvenza.
 */
export function prepareGymTransition(kind: 'enter' | 'exit', origin: Point): void {
  const root = document.documentElement
  const reduced = animationsOff(getGymSettings(), window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const duration = kind === 'enter' ? entryDuration(Date.now(), leftAt) : GYM_ENTRY_SHORT_MS + 100
  root.style.setProperty('--gym-x', `${Math.round(origin.x)}px`)
  root.style.setProperty('--gym-y', `${Math.round(origin.y)}px`)
  root.style.setProperty('--gym-r', `${Math.ceil(Math.hypot(window.innerWidth, window.innerHeight))}px`)
  root.style.setProperty('--gym-ms', `${reduced ? 200 : duration}ms`)
  root.dataset.gymVt = reduced ? 'fade' : kind
  if (kind === 'exit') markGymLeft()
  window.setTimeout(() => {
    delete root.dataset.gymVt
  }, duration + 300)
}
