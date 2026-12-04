import type { CheckinValues, Performance } from '../lib/coachCheckin'
import { throwIfError } from './dbErrors'
import { getSupabase } from './supabase'

// Check-in della scheda del coach, misure del corpo e spunte dei video (migrazione 020, ADR-094). RLS: solo righe proprie.

export interface StoredCheckin {
  week: number
  values: CheckinValues
}

interface CheckinRow {
  week: number
  avg_weight_kg: number | string | null
  energy: number | null
  sleep_hours: number | string | null
  sleep_quality: number | null
  pain_where: string | null
  pain_level: number | null
  performance: Performance | null
  fatigue: number | null
  note: string | null
}

const num = (value: number | string | null) => (value === null ? null : Number(value))

const toStored = (row: CheckinRow): StoredCheckin => ({
  week: row.week,
  values: {
    avgWeightKg: num(row.avg_weight_kg),
    energy: row.energy,
    sleepHours: num(row.sleep_hours),
    sleepQuality: row.sleep_quality,
    painWhere: row.pain_where ?? '',
    painLevel: row.pain_level,
    performance: row.performance,
    fatigue: row.fatigue,
    note: row.note ?? '',
  },
})

export async function listCheckins(programKey: string): Promise<StoredCheckin[]> {
  const { data, error } = await getSupabase()
    .from('coach_checkins')
    .select('week, avg_weight_kg, energy, sleep_hours, sleep_quality, pain_where, pain_level, performance, fatigue, note')
    .eq('program_key', programKey)
    .order('week')
  throwIfError(error)
  return ((data ?? []) as CheckinRow[]).map(toStored)
}

/** Un check-in per settimana: salvarlo di nuovo lo sostituisce. */
export async function saveCheckin(programKey: string, week: number, values: CheckinValues): Promise<void> {
  const { error } = await getSupabase()
    .from('coach_checkins')
    .upsert(
      {
        program_key: programKey,
        week,
        avg_weight_kg: values.avgWeightKg,
        energy: values.energy,
        sleep_hours: values.sleepHours,
        sleep_quality: values.sleepQuality,
        pain_where: values.painWhere === '' ? null : values.painWhere,
        pain_level: values.painLevel,
        performance: values.performance,
        fatigue: values.fatigue,
        note: values.note === '' ? null : values.note,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,program_key,week' },
    )
  throwIfError(error)
}

export interface WaistMeasure {
  date: string
  cm: number
}

/** Misure della vita tra due giorni (compresi), per data. */
export async function listWaist(from: string, to: string): Promise<WaistMeasure[]> {
  const { data, error } = await getSupabase()
    .from('body_measurements')
    .select('measured_on, value_cm')
    .eq('kind', 'waist')
    .gte('measured_on', from)
    .lte('measured_on', to)
    .order('measured_on')
  throwIfError(error)
  return ((data ?? []) as { measured_on: string; value_cm: number | string }[]).map((row) => ({ date: row.measured_on, cm: Number(row.value_cm) }))
}

/** Una misura al giorno: la seconda dello stesso giorno sostituisce la prima. */
export async function saveWaist(day: string, cm: number): Promise<void> {
  const { error } = await getSupabase()
    .from('body_measurements')
    .upsert({ measured_on: day, kind: 'waist', value_cm: cm }, { onConflict: 'user_id,kind,measured_on' })
  throwIfError(error)
}

export async function listVideoChecks(programKey: string): Promise<string[]> {
  const { data, error } = await getSupabase().from('coach_video_checks').select('item_key').eq('program_key', programKey)
  throwIfError(error)
  return ((data ?? []) as { item_key: string }[]).map((row) => row.item_key)
}

export async function setVideoCheck(programKey: string, itemKey: string, done: boolean): Promise<void> {
  if (done) {
    const { error } = await getSupabase()
      .from('coach_video_checks')
      .upsert({ program_key: programKey, item_key: itemKey }, { onConflict: 'user_id,program_key,item_key', ignoreDuplicates: true })
    throwIfError(error)
    return
  }
  const { error } = await getSupabase().from('coach_video_checks').delete().eq('program_key', programKey).eq('item_key', itemKey)
  throwIfError(error)
}
