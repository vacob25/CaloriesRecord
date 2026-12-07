import { Link, useLocation } from 'react-router-dom'

import { activeGymTab, GYM_TABS, type GymTabIcon } from './gymNav'

const PATHS: Record<GymTabIcon, string> = {
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
  progress: 'M4 19h16M6 15l4-4 3 3 5-6',
  plan: 'M7 4h10a1 1 0 0 1 1 1v15H6V5a1 1 0 0 1 1-1zM9 9h6M9 13h6M9 17h3',
  history: 'M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4',
}

/** Barra in basso della modalità Palestra: Home · Progressi · Scheda · Storico. Si vede solo nelle schermate di primo livello. */
export function GymNav() {
  const { pathname } = useLocation()
  const active = activeGymTab(pathname)
  return (
    <nav aria-label="Navigazione palestra" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <ul className="mx-auto grid h-nav max-w-[480px] grid-cols-4 items-center">
        {GYM_TABS.map((tab) => {
          const isActive = active?.to === tab.to
          return (
            <li key={tab.to} className="flex justify-center">
              <Link
                to={tab.to}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-3 text-[11px] transition-colors duration-200 ${isActive ? 'bg-green font-extrabold text-surface' : 'font-semibold text-muted'}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
                  <path d={PATHS[tab.icon]} />
                </svg>
                <span>{tab.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
