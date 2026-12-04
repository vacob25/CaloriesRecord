import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Ring } from '../../components/Ring'
import { cardClass, primaryButtonClass, secondaryButtonClass } from '../../components/ui'

// Pezzi base della modalità Palestra (ADR-096). I colori sono i token di [data-gym]: nessun colore scritto qui.
// SetRow e SegmentedControl arrivano con le schermate che li usano per prima (allenamento attivo, mappa/progressi).

/** Numero grande: font condensato, cifre di larghezza fissa (kg, ripetizioni, timer). */
export const numberClass = 'font-[family-name:var(--font-num)] font-extrabold tabular-nums'

export function Card({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <section aria-label={label} className={`${cardClass} border border-line p-4 ${className}`}>
      {children}
    </section>
  )
}

export function Chip({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'accent' }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-bold ${tone === 'accent' ? 'bg-green-tint text-green-dark' : 'bg-raised text-ink-2'}`}>
      {children}
    </span>
  )
}

/** Pulsante o collegamento con lo stesso aspetto: `to` per navigare, `onClick` per agire. */
export function Button({
  children,
  to,
  onClick,
  variant = 'primary',
  disabled,
}: {
  children: ReactNode
  to?: string
  onClick?: () => void
  variant?: 'primary' | 'secondary'
  disabled?: boolean
}) {
  const className = `${variant === 'primary' ? primaryButtonClass : secondaryButtonClass} flex items-center justify-center`
  if (to) {
    return (
      <Link to={to} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={className}>
      {children}
    </button>
  )
}

/** Un valore con la sua etichetta: "3 / 4" "Sedute questa settimana". */
export function Stat({ value, label, hint }: { value: string; label: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className={`${numberClass} text-[28px] leading-none`}>{value}</p>
      <p className="mt-1 text-[12px] font-semibold text-muted">{label}</p>
      {hint && <p className="text-[12px] text-ink-2">{hint}</p>}
    </div>
  )
}

/** Anello di avanzamento (riusa l'anello dell'app: il testo al centro porta il valore). */
export function ProgressRing({ fraction, label, children, size = 72 }: { fraction: number; label: string; children: ReactNode; size?: number }) {
  return (
    <Ring fraction={fraction} label={label} size={size} stroke={8}>
      {children}
    </Ring>
  )
}
