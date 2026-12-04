import { coachProgramSchema, type CoachProgram } from '../lib/coachProgram'
import { throwIfError } from './dbErrors'
import { getSupabase } from './supabase'

// Schede del coach (migrazione 019, ADR-093): il JSON importato, una riga per blocco. RLS: solo righe proprie.

export interface StoredCoachProgram {
  id: string
  importedAt: string
  /** null se il JSON salvato non è più valido per questa versione dell'app (non dovrebbe succedere: si valida all'import). */
  program: CoachProgram | null
  title: string
}

interface Row {
  id: string
  title: string
  imported_at: string
  data: unknown
}

const toStored = (row: Row): StoredCoachProgram => {
  const parsed = coachProgramSchema.safeParse(row.data)
  return { id: row.id, title: row.title, importedAt: row.imported_at, program: parsed.success ? parsed.data : null }
}

export async function listCoachPrograms(): Promise<StoredCoachProgram[]> {
  const { data, error } = await getSupabase()
    .from('coach_programs')
    .select('id, title, imported_at, data')
    .order('start_date', { ascending: false })
  throwIfError(error)
  const list = ((data ?? []) as Row[]).map(toStored)
  writeLocalCopy(list)
  return list
}

/** Salva un blocco già validato. Reimportare lo stesso blocco (stesso "id" nel file) lo sostituisce. */
export async function saveCoachProgram(program: CoachProgram): Promise<void> {
  const { error } = await getSupabase()
    .from('coach_programs')
    .upsert(
      { program_key: program.id, title: program.title, start_date: program.startDate, end_date: program.endDate, data: program, imported_at: new Date().toISOString() },
      { onConflict: 'user_id,program_key' },
    )
  throwIfError(error)
}

export async function deleteCoachProgram(id: string): Promise<void> {
  const { error } = await getSupabase().from('coach_programs').delete().eq('id', id)
  throwIfError(error)
}

// ─── Copia sul dispositivo per l'uso senza rete ───────────────────────────
// La scheda si consulta in palestra, dove spesso non c'è campo. Il database resta la fonte: questa è solo l'ultima copia
// letta, si riscrive a ogni lettura riuscita e si cancella all'uscita (prefisso "caloriesrecord.", lib/auth.ts).
// Eccezione motivata al "nessun dato solo in locale" (ADR-093): qui non c'è niente che non sia anche nel database.

const LOCAL_KEY = 'caloriesrecord.coach-programs.v1'

function writeLocalCopy(list: StoredCoachProgram[]) {
  try {
    globalThis.localStorage?.setItem(LOCAL_KEY, JSON.stringify(list))
  } catch {
    // Spazio pieno o storage non disponibile: senza copia locale la scheda si vede solo con la rete.
  }
}

export function readLocalCopy(): StoredCoachProgram[] | undefined {
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_KEY)
    if (!raw) return undefined
    const list = JSON.parse(raw) as { id: string; title: string; importedAt: string; program: unknown }[]
    if (!Array.isArray(list)) return undefined
    return list.map((item) => {
      const parsed = coachProgramSchema.safeParse(item.program)
      return { id: item.id, title: item.title, importedAt: item.importedAt, program: parsed.success ? parsed.data : null }
    })
  } catch {
    return undefined
  }
}
