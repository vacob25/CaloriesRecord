import { formatShortDate } from '../../../lib/dates'
import { formatNumber } from '../../../lib/numbers'

export interface ChartPoint {
  date: string
  value: number
}

/**
 * Grafico a linea in SVG (nessuna libreria). Con meno di 2 misure non disegna un "andamento": dice che manca il secondo punto.
 * Titolo = conclusione, scelta da chi chiama; sotto, una tabella testuale per chi non vede il grafico.
 */
export function LineChart({ title, unit, points }: { title: string; unit: string; points: readonly ChartPoint[] }) {
  if (points.length < 2) {
    return (
      <figure className="rounded-button border border-line p-3">
        <figcaption className="text-[14px] font-bold">{title}</figcaption>
        <p className="mt-1 text-[13px] text-muted">{points.length === 0 ? 'Nessuna misura.' : `Una sola misura (${formatNumber(points[0]!.value, 1)} ${unit}): ancora nessun andamento.`}</p>
      </figure>
    )
  }
  const width = 300
  const height = 110
  const pad = { l: 34, r: 8, t: 8, b: 18 }
  const values = points.map((point) => point.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const x = (index: number) => pad.l + (index / (points.length - 1)) * (width - pad.l - pad.r)
  const y = (value: number) => pad.t + (1 - (value - lo) / span) * (height - pad.t - pad.b)
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ')
  return (
    <figure className="rounded-button border border-line p-3">
      <figcaption className="text-[14px] font-bold">{title}</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-1 h-auto w-full" role="img" aria-label={`${title}. Da ${formatNumber(points[0]!.value, 1)} a ${formatNumber(points[points.length - 1]!.value, 1)} ${unit}.`}>
        <line x1={pad.l} x2={width - pad.r} y1={y(lo)} y2={y(lo)} stroke="var(--color-line)" />
        <line x1={pad.l} x2={width - pad.r} y1={y(hi)} y2={y(hi)} stroke="var(--color-line)" strokeDasharray="3 3" />
        <text x={pad.l - 4} y={y(hi) + 4} textAnchor="end" fontSize="10" fill="var(--color-muted)">{formatNumber(hi, 0)}</text>
        <text x={pad.l - 4} y={y(lo) + 4} textAnchor="end" fontSize="10" fill="var(--color-muted)">{formatNumber(lo, 0)}</text>
        <path d={path} fill="none" stroke="var(--color-green)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((point, index) => (
          <circle key={point.date + index} cx={x(index)} cy={y(point.value)} r={index === points.length - 1 ? 4 : 2.5} fill="var(--color-green)" />
        ))}
        <text x={pad.l} y={height - 4} fontSize="10" fill="var(--color-muted)">{formatShortDate(points[0]!.date)}</text>
        <text x={width - pad.r} y={height - 4} textAnchor="end" fontSize="10" fill="var(--color-muted)">{formatShortDate(points[points.length - 1]!.date)}</text>
      </svg>
      <details className="mt-1">
        <summary className="min-h-8 cursor-pointer text-[12px] text-muted">Valori</summary>
        <ul className="text-[13px] tabular-nums">
          {points.map((point, index) => (
            <li key={point.date + index}>
              {formatShortDate(point.date)}: {formatNumber(point.value, 1)} {unit}
            </li>
          ))}
        </ul>
      </details>
    </figure>
  )
}
