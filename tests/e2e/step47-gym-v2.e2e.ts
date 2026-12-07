import { chromium, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'

import { check, lit, login, resetDatabase, seedProfile, sql, USERS, wire } from './support/harness'

// Gym V2, prompt 7 (ADR-102): flusso completo dell'allenamento dalla scheda del coach (fittizia), chiusura automatica con
// conferma, impostazioni, e lettura dei dati scritti prima della migrazione 021.

const A = () => USERS.a!.id
const APP = 'http://localhost:4180'
const PROGRAM = readFileSync(new URL('../../src/lib/__fixtures__/coach-program-fittizio.json', import.meta.url), 'utf8')

function seedProgram(): string {
  const data = JSON.parse(PROGRAM) as { id: string; title: string; startDate: string; endDate: string }
  sql(`insert into public.coach_programs (user_id, program_key, title, start_date, end_date, data)
    values (${lit(A())}, ${lit(data.id)}, ${lit(data.title)}, ${lit(data.startDate)}, ${lit(data.endDate)}, ${lit(PROGRAM)}::jsonb)`)
  return sql('select id from public.coach_programs')
}

const setsOf = (exercise: string) =>
  sql(`select string_agg(coalesce(weight_kg::text, '-') || 'x' || coalesce(reps::text, '-') || ':' || done, ',' order by set_number)
    from public.workout_sets s join public.workout_session_exercises e on e.id = s.session_exercise_id where e.exercise_name = ${lit(exercise)}`)

test('Step 47 · allenamento dalla scheda: serie, superserie, pausa, app chiusa, ripresa, fine', async () => {
  resetDatabase()
  seedProfile()
  const programId = seedProgram()
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Europe/Rome' })
  await wire(ctx)
  let p = await ctx.newPage()
  const errs: string[] = []
  p.on('pageerror', (e) => errs.push(e.message))
  await login(p)

  // Avvio: giovedì "Sopra" = superserie B (panca 3 serie, croci 1 serie).
  await p.goto(`${APP}/palestra/allenamento/nuovo?scheda=${programId}&sett=1`)
  await p.getByRole('button', { name: /^Giovedì · Sopra/ }).click()
  const card = p.getByRole('region', { name: 'Serie da fare' })
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Panca di prova')
  await expect(card).toContainText('Superserie B')
  check(sql('select status from public.workout_sessions') === 'active', 'allenamento in corso')
  check(sql(`select string_agg(exercise_name || ':' || coalesce(superset_group, '-'), ',' order by position) from public.workout_session_exercises`) === 'Panca di prova:B,Croci di prova:B', 'esercizi e superserie dalla scheda')

  // Serie 1 della panca.
  await card.getByLabel('Peso (kg)').fill('40')
  await card.getByLabel('Peso (kg)').blur()
  await card.getByLabel('Ripetizioni (rip.)').fill('8')
  await card.getByLabel('Ripetizioni (rip.)').blur()
  await card.getByRole('button', { name: '2', exact: true }).click()
  await card.getByRole('button', { name: 'Fatto', exact: true }).click()
  await expect.poll(() => setsOf('Panca di prova')).toMatch(/^40\.0x8:true,/)
  check(sql(`select rir from public.workout_sets s join public.workout_session_exercises e on e.id = s.session_exercise_id where e.exercise_name = 'Panca di prova' and set_number = 1`) === '2', 'RIR reale salvato')

  // Superserie: subito le croci, senza recupero.
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Croci di prova')
  await expect(p.getByText(/^Subito .*niente recupero/)).toBeVisible()
  await card.getByLabel('Peso (kg)').fill('10')
  await card.getByLabel('Peso (kg)').blur()
  await card.getByLabel('Ripetizioni (rip.)').fill('12')
  await card.getByLabel('Ripetizioni (rip.)').blur()
  await card.getByRole('button', { name: 'Fatto', exact: true }).click()
  await expect.poll(() => setsOf('Croci di prova')).toBe('10.0x12:true')
  // Fine coppia: recupero, poi di nuovo la panca (serie 2).
  await expect(p.getByRole('timer', { name: 'Recupero' })).toBeVisible()
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Panca di prova')
  await expect(card).toContainText('Serie 2 di 3')

  // Pausa, poi l'app si chiude (pagina chiusa) e si riapre.
  await p.getByRole('button', { name: 'Pausa', exact: true }).click()
  await expect.poll(() => sql('select status from public.workout_sessions')).toBe('paused')
  check(sql(`select jsonb_array_length(pauses) || ':' || (pauses -> 0 ->> 'to' is null) from public.workout_sessions`) === '1:true', 'pausa aperta salvata')
  const sessionId = sql('select id from public.workout_sessions')
  await p.close()
  p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`${APP}/palestra`)
  await p.getByRole('link', { name: 'Riprendi allenamento' }).click()
  await expect(p).toHaveURL(new RegExp(`/palestra/allenamento/${sessionId}$`))
  await expect(p.getByText(/^In pausa: il tempo non conta/)).toBeVisible()
  await p.getByRole('button', { name: 'Riprendi', exact: true }).click()
  await expect.poll(() => sql('select status from public.workout_sessions')).toBe('active')
  check(sql(`select (pauses -> 0 ->> 'to') is not null from public.workout_sessions`) === 't', 'pausa chiusa alla ripresa')
  const card2 = p.getByRole('region', { name: 'Serie da fare' })
  await expect(card2.getByRole('heading', { level: 2 })).toHaveText('Panca di prova')
  await expect(card2).toContainText('Serie 2 di 3')
  await expect(card2.getByLabel('Peso (kg)')).toHaveValue('40') // valori proposti dalla serie prima

  // Fine: si termina anche con serie da fare, conta nelle statistiche.
  await p.getByRole('button', { name: 'Termina allenamento' }).click()
  await p.getByRole('region', { name: 'Termina allenamento' }).getByRole('button', { name: 'Termina', exact: true }).click()
  await expect.poll(() => sql("select status || ':' || (ended_at is not null) from public.workout_sessions")).toBe('completed:true')
  check(errs.length === 0, `nessun errore di pagina ${errs.join(' | ')}`)
  await b.close()
})

test('Step 47 · chiusura automatica: soglia dalle impostazioni, bozza, conferma', async () => {
  resetDatabase()
  seedProfile()
  // Allenamento aperto e fermo da 4 ore (scritto come lo scriverebbe l'app, ma "dimenticato").
  sql(`insert into public.workout_sessions (user_id, session_date, started_at, day_name, status, last_activity_at)
    values (${lit(A())}, (now() at time zone 'Europe/Rome')::date, now() - interval '5 hours', 'Dimenticato', 'active', now() - interval '4 hours')`)
  const lastActivity = sql('select last_activity_at from public.workout_sessions')
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Europe/Rome' })
  await wire(ctx)
  // Soglia a 6 ore scelta prima di entrare: 4 ore non bastano.
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('impostato')) {
      localStorage.setItem('caloriesrecord.gymSettings', JSON.stringify({ autoCloseHours: 6 }))
      sessionStorage.setItem('impostato', '1')
    }
  })
  const p = await ctx.newPage()
  const errs: string[] = []
  p.on('pageerror', (e) => errs.push(e.message))
  await login(p)
  await p.goto(`${APP}/palestra/impostazioni`)
  await expect(p.getByRole('radio', { name: '6 ore' })).toBeChecked()
  await p.waitForTimeout(800)
  check(sql('select status from public.workout_sessions') === 'active', 'con soglia 6 ore resta aperto')

  // Soglia a 3 ore: al ritorno in Home diventa bozza, chiusa all'ultima attività.
  await p.getByText('3 ore', { exact: true }).click()
  await expect(p.getByRole('radio', { name: '3 ore' })).toBeChecked()
  await p.goto(`${APP}/palestra`)
  await expect.poll(() => sql('select status from public.workout_sessions')).toBe('auto_closed_draft')
  check(sql('select ended_at = last_activity_at from public.workout_sessions') === 't', 'fine = ultima attività')
  check(sql('select last_activity_at from public.workout_sessions') === lastActivity, 'ultima attività invariata')
  const banner = p.getByRole('region', { name: 'Allenamenti da confermare' })
  await expect(banner).toContainText('Allenamento chiuso in automatico')
  await expect(banner).toContainText('Dimenticato')

  // Conferma → conta nelle statistiche, il banner sparisce. Ripetere il controllo non cambia nulla.
  await banner.getByRole('button', { name: /^Conferma/ }).click()
  await expect.poll(() => sql('select status from public.workout_sessions')).toBe('completed')
  await expect(banner).toHaveCount(0)
  await p.reload()
  await p.getByRole('heading', { name: 'Palestra', level: 1 }).waitFor()
  await p.waitForTimeout(500)
  check(sql('select status from public.workout_sessions') === 'completed', 'idempotente: resta confermato')
  check(errs.length === 0, `nessun errore di pagina ${errs.join(' | ')}`)
  await b.close()
})

test('Step 47 · migrazione 021 su dati vecchi: valori coerenti e app che li mostra', async () => {
  // 1. Database separato con le migrazioni fino alla 020, righe "vecchie", poi la 021.
  const DB = 'e2e_mig021'
  const psql = (db: string, args: string[]) => execFileSync('psql', ['-At', '-v', 'ON_ERROR_STOP=1', '-q', '-d', db, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim()
  psql('postgres', ['-c', `drop database if exists ${DB}`, '-c', `create database ${DB}`])
  try {
    psql(DB, ['-f', 'tests/e2e/setup/supabase-stub.sql'])
    const files = readdirSync('supabase/migrations').filter((name) => name.endsWith('.sql')).sort()
    for (const name of files.filter((file) => file < '021')) psql(DB, ['-f', `supabase/migrations/${name}`])
    psql(DB, ['-c', `insert into auth.users (id, email, aud, role) values ('${A()}', 'a@example.test', 'authenticated', 'authenticated')`])
    psql(DB, ['-c', `insert into public.workout_sessions (id, user_id, session_date, started_at, ended_at, day_name) values
      ('00000000-0000-0000-0000-0000000000c1', '${A()}', '2026-11-02', '2026-11-02 17:00+00', '2026-11-02 18:10+00', 'Vecchio finito'),
      ('00000000-0000-0000-0000-0000000000c2', '${A()}', '2026-11-03', '2026-11-03 17:00+00', null, 'Vecchio aperto')`])
    psql(DB, ['-c', `insert into public.workout_session_exercises (id, user_id, session_id, catalog_id, exercise_name, position, equipment, primary_muscles)
      select '00000000-0000-0000-0000-0000000000e1', '${A()}', '00000000-0000-0000-0000-0000000000c2', id, name_it, 0, equipment, primary_muscles from public.exercise_catalog limit 1`])
    psql(DB, ['-c', `insert into public.workout_sets (user_id, session_exercise_id, set_number, weight_kg, reps, done, completed_at)
      values ('${A()}', '00000000-0000-0000-0000-0000000000e1', 1, 50, 8, true, '2026-11-03 17:20+00')`])
    for (const name of files.filter((file) => file >= '021')) psql(DB, ['-f', `supabase/migrations/${name}`])
    const rows = psql(DB, ['-c', `select day_name || ':' || status || ':' || to_char(last_activity_at at time zone 'UTC', 'HH24:MI') || ':' || pauses::text from public.workout_sessions order by session_date`])
    check(rows === 'Vecchio finito:completed:18:10:[]\nVecchio aperto:active:17:20:[]', `backfill della 021 (${rows.replace('\n', ' | ')})`)
    const sets = psql(DB, ['-c', `select coalesce(rir::text, '-') || ':' || coalesce(note, '-') || ':' || pain from public.workout_sets`])
    check(sets === '-:-:false', 'serie vecchie: RIR e nota vuoti, niente dolore')
  } finally {
    psql('postgres', ['-c', `drop database if exists ${DB}`])
  }

  // 2. Nel database dei test: righe scritte solo con le colonne di prima (i nuovi campi prendono i predefiniti) → l'app le legge.
  resetDatabase()
  seedProfile()
  sql(`insert into public.workout_sessions (user_id, session_date, started_at, ended_at, day_name, status, last_activity_at)
    values (${lit(A())}, (now() at time zone 'Europe/Rome')::date - 1, now() - interval '26 hours', now() - interval '25 hours', 'Seduta vecchia', 'completed', now() - interval '25 hours')`)
  sql(`insert into public.workout_session_exercises (user_id, session_id, catalog_id, exercise_name, position, equipment, primary_muscles, status)
    select ${lit(A())}, (select id from public.workout_sessions), id, name_it, 0, equipment, primary_muscles, 'done' from public.exercise_catalog where name_it = 'Panca piana con manubri'`)
  sql(`insert into public.workout_sets (user_id, session_exercise_id, set_number, weight_kg, reps, done, completed_at)
    select ${lit(A())}, id, 1, 30, 10, true, now() - interval '25 hours' from public.workout_session_exercises`)
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Europe/Rome' })
  await wire(ctx)
  const p = await ctx.newPage()
  const errs: string[] = []
  p.on('pageerror', (e) => errs.push(e.message))
  await login(p)
  await p.goto(`${APP}/palestra/allenamenti`)
  await p.getByRole('link', { name: /Seduta vecchia/ }).click()
  await expect(p.getByText('Panca piana con manubri').first()).toBeVisible()
  await p.goto(`${APP}/palestra/progressi?t=esercizi`)
  await expect(p.getByText(/Panca piana con manubri/).first()).toBeVisible()
  check(errs.length === 0, `nessun errore di pagina ${errs.join(' | ')}`)
  await b.close()
})
