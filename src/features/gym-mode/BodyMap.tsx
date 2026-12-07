import { useRef } from 'react'

import { LEVEL_TEXT, REGIONS, type BodyMapData, type Level, type RegionId, type View } from '../../lib/bodyMap'

// Mappa del corpo disegnata in proprio (nessun asset esterno). Coordinate in un riquadro 200 × 380; le forme di destra sono lo
// specchio di quelle di sinistra. Ogni regione ha un id, un'etichetta e uno stato; oltre al colore c'è il tratteggio (giallo) e
// l'etichetta numerica nel pannello e nell'elenco, quindi il colore non è l'unica informazione (ADR-100).

type Shape = { d: string } | { cx: number; cy: number; rx: number; ry: number; rot?: number }

const mirrorPath = (d: string): string => d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${200 - Number(x)} ${y}`)
const pair = (d: string): Shape[] => [{ d }, { d: mirrorPath(d) }]
const pairEllipse = (cx: number, cy: number, rx: number, ry: number, rot = 0): Shape[] => [{ cx, cy, rx, ry, rot }, { cx: 200 - cx, cy, rx, ry, rot: -rot }]

const SHAPES: Record<View, Partial<Record<RegionId, Shape[]>>> = {
  front: {
    chest: pair('M99 66 L72 68 Q66 80 70 98 Q84 108 99 104 Z'),
    delt_front: pairEllipse(61, 70, 9, 11, -20),
    delt_side: pairEllipse(52, 82, 6, 12, -10),
    biceps: pairEllipse(49, 113, 7.5, 17, 8),
    forearms: pairEllipse(41, 156, 6.5, 20, 8),
    abs: [{ d: 'M88 110 L112 110 Q114 150 110 190 L90 190 Q86 150 88 110 Z' }],
    quads: pair('M78 200 Q70 245 80 292 L97 292 Q99 245 97 200 Z'),
    calves: pairEllipse(87, 332, 8, 24),
  },
  back: {
    traps: [{ d: 'M100 56 Q84 62 74 74 Q90 84 100 98 Q110 84 126 74 Q116 62 100 56 Z' }],
    delt_rear: pairEllipse(61, 76, 9, 11, -20),
    delt_side: pairEllipse(52, 84, 6, 12, -10),
    back: pair('M99 102 Q84 92 72 92 Q68 122 78 152 Q88 160 99 160 Z'),
    lower_back: [{ d: 'M90 162 L110 162 Q112 180 108 194 L92 194 Q88 180 90 162 Z' }],
    triceps: pairEllipse(49, 113, 7.5, 17, 8),
    forearms: pairEllipse(41, 156, 6.5, 20, 8),
    glutes: pairEllipse(88, 210, 13, 14),
    hamstrings: pair('M76 228 Q70 262 80 296 L97 296 Q99 262 96 228 Z'),
    calves: pairEllipse(87, 330, 8, 26),
  },
}

const SILHOUETTE = [
  'M70 58 Q100 50 130 58 L134 130 Q128 175 124 196 L76 196 Q72 175 66 130 Z',
  ...[
    'M66 60 Q50 62 46 84 L38 140 Q34 170 32 188 L44 192 Q50 168 56 140 L66 110 Z',
    'M76 194 L99 194 L98 300 L94 372 L78 372 L74 300 Z',
  ].flatMap((d) => [d, mirrorPath(d)]),
]

const FILL: Record<Level, string> = {
  none: 'var(--color-heat-none)',
  untargeted: 'var(--color-heat-none)',
  partial: 'url(#bm-hatch)',
  full: 'var(--color-heat)',
  over: 'var(--color-heat-strong)',
}

interface Props {
  data: BodyMapData
  view: View
  onViewChange?: (view: View) => void
  selected?: RegionId | null
  onSelect?: (id: RegionId) => void
  /** Mini: solo disegno, fronte e retro affiancati, senza interazione. */
  mini?: boolean
}

function Figure({ data, view, selected, onSelect, idPrefix }: { data: BodyMapData; view: View; selected?: RegionId | null; onSelect?: (id: RegionId) => void; idPrefix: string }) {
  const interactive = onSelect !== undefined
  const order = REGIONS.filter((region) => SHAPES[view][region.id])
  return (
    <svg viewBox="0 0 200 380" className="h-auto w-full" role={interactive ? 'group' : 'img'} aria-label={interactive ? (view === 'front' ? 'Mappa del corpo, vista frontale' : 'Mappa del corpo, vista posteriore') : undefined} aria-hidden={interactive ? undefined : true}>
      <defs>
        <pattern id={`${idPrefix}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="var(--color-amber)" fillOpacity="0.45" />
          <rect width="2.4" height="6" fill="var(--color-amber)" />
        </pattern>
      </defs>
      <g fill="var(--color-raised)" stroke="var(--color-line)" strokeWidth="1">
        <circle cx="100" cy="28" r="16" />
        <rect x="92" y="40" width="16" height="16" rx="4" />
        {SILHOUETTE.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {order.map((region, index) => {
        const stat = data.regions[region.id]
        const isSelected = selected === region.id
        const props = {
          fill: FILL[stat.level].replace('bm-hatch', `${idPrefix}-hatch`),
          stroke: isSelected ? 'var(--color-ink)' : stat.level === 'over' ? 'var(--color-ink-2)' : 'var(--color-bg)',
          strokeWidth: isSelected || stat.level === 'over' ? 2.2 : 1,
        }
        const label = `${region.label}: ${stat.sets} serie${stat.target !== null ? ` su ${Math.round(stat.target)}` : ''}. ${LEVEL_TEXT[stat.level]}`
        return (
          <g
            key={region.id}
            className="gym-fill"
            style={{ ['--i' as string]: `${index * 40}ms` }}
            {...(interactive
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': label,
                  'aria-pressed': isSelected,
                  onClick: () => onSelect(region.id),
                  onKeyDown: (event: React.KeyboardEvent) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelect(region.id)
                    }
                  },
                  style: { ['--i' as string]: `${index * 40}ms`, cursor: 'pointer', outline: 'none' },
                }
              : {})}
          >
            {(SHAPES[view][region.id] ?? []).map((shape, shapeIndex) =>
              'd' in shape ? <path key={shapeIndex} d={shape.d} {...props} /> : <ellipse key={shapeIndex} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} transform={shape.rot ? `rotate(${shape.rot} ${shape.cx} ${shape.cy})` : undefined} {...props} />,
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** La mappa: fronte/retro con interruttore o scorrimento; in versione mini mostra le due viste affiancate. */
export function BodyMap({ data, view, onViewChange, selected, onSelect, mini = false }: Props) {
  const startX = useRef<number | null>(null)
  if (mini) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <Figure data={data} view="front" idPrefix="bmf" />
        <Figure data={data} view="back" idPrefix="bmb" />
      </div>
    )
  }
  return (
    <div>
      <div role="group" aria-label="Vista" className="mb-2 grid grid-cols-2 gap-2">
        {(['front', 'back'] as const).map((item) => (
          <button key={item} type="button" aria-pressed={view === item} onClick={() => onViewChange?.(item)} className={`min-h-11 rounded-button border text-[14px] font-bold ${view === item ? 'border-green bg-green text-surface' : 'border-line'}`}>
            {item === 'front' ? 'Fronte' : 'Retro'}
          </button>
        ))}
      </div>
      <div
        className="mx-auto max-w-[260px] touch-pan-y"
        onTouchStart={(event) => (startX.current = event.touches[0]?.clientX ?? null)}
        onTouchEnd={(event) => {
          const end = event.changedTouches[0]?.clientX
          if (startX.current !== null && end !== undefined && Math.abs(end - startX.current) > 60) onViewChange?.(view === 'front' ? 'back' : 'front')
          startX.current = null
        }}
      >
        <Figure key={view} data={data} view={view} selected={selected} onSelect={onSelect} idPrefix="bm" />
      </div>
    </div>
  )
}
