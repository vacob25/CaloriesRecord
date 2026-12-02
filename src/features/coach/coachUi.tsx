import type { ReactNode } from 'react'

import { cardClass } from '../../components/ui'

/** Pezzi di interfaccia condivisi dalle tab della scheda del coach. */

export function Card({ title, children, id }: { title?: string; children: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={title && id ? id : undefined} className={`${cardClass} p-4`}>
      {title && (
        <h2 id={id} className="mb-2 text-[15px] font-bold">
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

/** Etichetta piccola in maiuscolo (come i titoli dei riquadri della scheda). */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="block text-[11px] font-bold tracking-wide text-green-dark uppercase">{children}</span>
}

export function Chip({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'green' | 'orange' | 'ink' }) {
  const tones = {
    plain: 'border border-line bg-surface text-ink',
    green: 'bg-green-tint text-green-dark',
    orange: 'border border-orange text-orange-text',
    ink: 'bg-ink text-surface',
  }
  return <span className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-[13px] font-semibold ${tones[tone]}`}>{children}</span>
}

/** Riquadro con il bordo a sinistra (note, avvisi). */
export function Callout({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' }) {
  return <div className={`rounded-button border-l-4 bg-surface p-4 text-[15px] ${tone === 'warning' ? 'border-orange' : 'border-blue'}`}>{children}</div>
}

/** Titolo in grassetto seguito dal testo, come nella scheda ("Note generali. Settimana 1 …"). */
export function Lead({ title, text }: { title: string; text: string }) {
  const glue = /^[,.:;)]/.test(text) ? '' : ' '
  return (
    <p>
      <strong className="font-extrabold">{title}</strong>
      {glue}
      {text}
    </p>
  )
}

/** Selettore a pulsanti (settimana, seduta, tab): un solo valore scelto. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  highlight,
}: {
  label: string
  options: { value: T; label: string; hint?: string }[]
  value: T
  onChange: (value: T) => void
  /** Valore da segnare con un puntino (es. la settimana di oggi). */
  highlight?: T
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          aria-label={option.hint ? `${option.label}, ${option.hint}` : undefined}
          onClick={() => onChange(option.value)}
          className={`relative min-h-11 min-w-11 rounded-full px-3 text-[14px] font-bold ${value === option.value ? 'bg-ink text-surface' : 'border border-line bg-surface text-ink-2'}`}
        >
          {option.label}
          {highlight === option.value && <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-green" />}
        </button>
      ))}
    </div>
  )
}
