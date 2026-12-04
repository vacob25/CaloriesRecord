import { useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'

import { ConfirmButton } from '../../components/ConfirmButton'
import { ScreenHeader } from '../../components/ScreenHeader'
import { EmptyState, ErrorState, FormMessage, ListSkeleton } from '../../components/States'
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '../../components/ui'
import { errorMessage } from '../../data/dbErrors'
import { useCoachProgramActions, useCoachPrograms } from '../../data/queries'
import { formatShortDate } from '../../lib/dates'
import { parseCoachProgram, type CoachProgram } from '../../lib/coachProgram'

/** Palestra → Scheda del coach: i blocchi importati e l'import da file (ADR-093). */
export function CoachProgramsScreen() {
  const programs = useCoachPrograms()
  const list = programs.data ?? []
  return (
    <>
      <ScreenHeader title="Scheda del coach" backTo="/palestra" />
      <p className="px-5 pt-1 text-[13px] font-semibold text-ink-2">La scheda del tuo coach, da consultare anche senza rete.</p>
      {programs.isPending && <ListSkeleton rows={2} />}
      {programs.isError && list.length === 0 && <ErrorState message={errorMessage(programs.error)} onRetry={() => void programs.refetch()} />}
      {programs.isSuccess && list.length === 0 && <EmptyState text="Nessuna scheda. Importa il file della scheda qui sotto." />}
      {list.length > 0 && (
        <ul className="space-y-3 px-5 pt-4">
          {list.map((item) => (
            <li key={item.id}>
              <ProgramRow id={item.id} title={item.title} program={item.program} />
            </li>
          ))}
        </ul>
      )}
      <ImportSection />
    </>
  )
}

function ProgramRow({ id, title, program }: { id: string; title: string; program: CoachProgram | null }) {
  const { remove } = useCoachProgramActions()
  return (
    <div className={`${cardClass} p-4`}>
      {program ? (
        <Link to={`/palestra/scheda-coach/${id}`} className="flex min-h-12 items-center justify-between gap-2">
          <span>
            <span className="block text-[17px] font-extrabold">{program.title}</span>
            <span className="block text-[13px] text-muted">
              {formatShortDate(program.startDate)} → {formatShortDate(program.endDate)} · {program.weeksCount} settimane
            </span>
          </span>
          <span aria-hidden="true" className="text-[20px] text-muted">
            ›
          </span>
        </Link>
      ) : (
        <p className="text-[15px] text-ink-2">
          <span className="font-bold text-ink">{title}</span>: il file salvato non si legge più. Importalo di nuovo.
        </p>
      )}
      <div className="mt-3">
        <ConfirmButton label="Elimina scheda" confirmLabel="Elimina" busyLabel="Eliminazione…" busy={remove.isPending} onConfirm={() => remove.mutate(id)} />
      </div>
      {remove.isError && <FormMessage kind="error">{errorMessage(remove.error)}</FormMessage>}
    </div>
  )
}

function ImportSection() {
  const { save } = useCoachProgramActions()
  const [errors, setErrors] = useState<string[]>([])
  const [pasted, setPasted] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)

  function importText(raw: string) {
    setSaved(null)
    const result = parseCoachProgram(raw)
    if (!result.ok) return setErrors(result.errors)
    setErrors([])
    save.mutate(result.program, {
      onSuccess: () => {
        setSaved(result.program.title)
        setPasted('')
      },
    })
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 256 * 1024) return setErrors(['Il file è troppo grande (massimo 256 kB).'])
    importText(await file.text())
  }

  return (
    <section aria-labelledby="import-title" className={`${cardClass} mx-5 mt-4 p-5`}>
      <h2 id="import-title" className="text-[18px] font-extrabold">
        Importa una scheda
      </h2>
      <p className="mt-1 text-[13px] text-muted">
        File JSON della scheda. Resta solo nel tuo account; se importi di nuovo lo stesso blocco, sostituisce quello di prima.
      </p>
      <label className={`${primaryButtonClass} mt-4 flex cursor-pointer items-center justify-center`}>
        {save.isPending ? 'Importazione…' : 'Scegli il file'}
        <input type="file" accept="application/json,.json" className="sr-only" onChange={(event) => void handleFile(event)} disabled={save.isPending} />
      </label>
      <button type="button" onClick={() => setShowPaste(!showPaste)} aria-expanded={showPaste} className={`${secondaryButtonClass} mt-3`}>
        Oppure incolla il testo
      </button>
      {showPaste && (
        <div className="mt-3">
          <label htmlFor="coach-json" className="block text-[13px] font-semibold text-ink-2">
            Testo del file
          </label>
          <textarea id="coach-json" value={pasted} onChange={(event) => setPasted(event.target.value)} rows={6} className={`${inputClass} py-3 font-mono text-[13px]`} />
          <button type="button" onClick={() => importText(pasted)} disabled={save.isPending || pasted.trim() === ''} className={`${primaryButtonClass} mt-3`}>
            Importa
          </button>
        </div>
      )}
      {errors.length > 0 && (
        <FormMessage kind="error">
          <span>
            File non valido:
            <span className="mt-1 block text-[13px] font-normal">{errors.join(' · ')}</span>
          </span>
        </FormMessage>
      )}
      {save.isError && <FormMessage kind="error">{errorMessage(save.error)}</FormMessage>}
      {saved && (
        <p role="status" className="mt-3 text-[13px] font-semibold text-green-dark">
          Importata: {saved}.
        </p>
      )}
    </section>
  )
}
