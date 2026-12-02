import type { CoachProgram } from '../../lib/coachProgram'
import { Callout, Card, Lead } from './coachUi'

/** Riquadro STOP della sicurezza (pagina 7), usato anche in Guida. */
export function StopBox({ program }: { program: CoachProgram }) {
  return (
    <div role="note" className="rounded-button border-l-4 border-orange bg-surface p-4 text-[15px]">
      <Lead title="STOP." text={program.safety.stop} />
    </div>
  )
}

/** Tab Guida: come leggere la scheda (pagina 2), come progredire e situazioni particolari (pagina 6), sicurezza. */
export function CoachGuide({ program }: { program: CoachProgram }) {
  return (
    <div className="space-y-3">
      <h2 className="text-[18px] font-extrabold">Come leggere la scheda</h2>
      {program.glossary.map((item) => (
        <Callout key={item.term} tone={item.tone}>
          <Lead title={item.term} text={item.text} />
        </Callout>
      ))}

      <h2 className="pt-2 text-[18px] font-extrabold">Come progredire</h2>
      <div className="grid gap-2">
        {program.progression.quadrants.map((quadrant) => (
          <Card key={quadrant.title} title={quadrant.title} id={`quad-${quadrant.title}`}>
            <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
              {quadrant.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {program.progression.special.length > 0 && (
        <Card title="Situazioni particolari" id="special-title">
          <dl className="divide-y divide-line">
            {program.progression.special.map((item) => (
              <div key={item.situation} className="py-2">
                <dt className="text-[15px] font-bold">{item.situation}</dt>
                <dd className="mt-0.5 text-[15px] text-ink-2">{item.action}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      <Callout>
        <Lead title={program.progression.doubleProgression.title} text={program.progression.doubleProgression.text} />
      </Callout>

      <h2 className="pt-2 text-[18px] font-extrabold">Sicurezza</h2>
      <StopBox program={program} />
    </div>
  )
}
