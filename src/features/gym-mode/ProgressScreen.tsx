import { ScreenHeader } from '../../components/ScreenHeader'
import { EmptyState } from '../../components/States'

/** Segnaposto: la sezione Progressi arriva con il Prompt 6 (grafici, record, mappa del corpo). */
export function ProgressScreen() {
  return (
    <>
      <ScreenHeader title="Progressi" />
      <div className="px-5 pt-4">
        <EmptyState text="Qui troverai grafici, record e la mappa dei muscoli. Arrivano con una prossima versione." />
      </div>
    </>
  )
}
