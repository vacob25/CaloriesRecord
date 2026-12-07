import { useEffect, useState } from 'react'

/** true quando la tastiera su schermo copre una parte consistente dello schermo: la barra in basso si nasconde per non salire sopra i campi. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => setOpen(window.innerHeight - viewport.height > 150)
    viewport.addEventListener('resize', update)
    return () => viewport.removeEventListener('resize', update)
  }, [])
  return open
}
