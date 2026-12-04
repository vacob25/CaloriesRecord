// Navigazione propria della modalità Palestra (ADR-096): quattro schede, visibili solo sulle schermate di primo livello.

export type GymTabIcon = 'home' | 'progress' | 'plan' | 'history'

export interface GymTab {
  to: string
  label: string
  icon: GymTabIcon
}

export const GYM_TABS: readonly GymTab[] = [
  { to: '/palestra', label: 'Home', icon: 'home' },
  { to: '/palestra/progressi', label: 'Progressi', icon: 'progress' },
  { to: '/palestra/scheda-coach', label: 'Scheda', icon: 'plan' },
  { to: '/palestra/allenamenti', label: 'Storico', icon: 'history' },
]

const trimSlash = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname)

/** La scheda accesa per un percorso di primo livello; null per le sotto-schermate (dove la barra non si vede). */
export function activeGymTab(pathname: string): GymTab | null {
  const path = trimSlash(pathname)
  return GYM_TABS.find((tab) => tab.to === path) ?? null
}

export const showGymNav = (pathname: string): boolean => activeGymTab(pathname) !== null
