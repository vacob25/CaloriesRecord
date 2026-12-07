import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import { OfflineBanner } from '../../components/OfflineBanner'
import { useGymSettings } from '../../data/gymSettings'
import { useAutoClose } from './useAutoClose'
import { GymNav } from './GymNav'
import { showGymNav } from './gymNav'
import { markGymLeft } from './gymTransition'
import { useKeyboardOpen } from './useKeyboardOpen'

const GYM_BG = '#0e1116'

/**
 * Modalità Palestra (ADR-096): layout a parte, fuori da quello con la barra inferiore dell'app. Il tema scuro vale solo qui
 * (`data-gym`); colore della barra di stato e sfondo dietro l'elastico di iOS seguono il tema e tornano come prima all'uscita.
 */
export function GymLayout() {
  const { pathname } = useLocation()
  const keyboard = useKeyboardOpen()
  const nav = showGymNav(pathname) && !keyboard
  useAutoClose()
  const motionOff = useGymSettings().animations === 'off'

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const previousMeta = meta?.getAttribute('content') ?? null
    const previousBg = document.documentElement.style.backgroundColor
    meta?.setAttribute('content', GYM_BG)
    document.documentElement.style.backgroundColor = GYM_BG
    return () => {
      if (previousMeta !== null) meta?.setAttribute('content', previousMeta)
      document.documentElement.style.backgroundColor = previousBg
      markGymLeft()
    }
  }, [])

  return (
    <div data-gym data-motion={motionOff ? 'off' : undefined} className="min-h-dvh bg-bg text-ink">
      <main className={`mx-auto min-h-dvh max-w-[480px] pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ${showGymNav(pathname) ? 'pb-[calc(var(--spacing-nav)+env(safe-area-inset-bottom)+16px)]' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]'}`}>
        <OfflineBanner />
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      {nav && <GymNav />}
    </div>
  )
}
