import { chromium, expect, test } from '@playwright/test'

import { check, lit, login, resetDatabase, seedProfile, sql, USERS, wire } from './support/harness'

// Fase 5a (ADR-091): sessione di allenamento. Da scheda, checklist da fare/fatto/saltato, serie, ultima volta, riepilogo.

const A = () => USERS.a!.id

test('Step 37 · allenamento: inizia, spunta, salta, termina, ultima volta, elimina', async () => {
  resetDatabase()
  seedProfile()
  // Scheda di prova: giorno "Push" con due esercizi del catalogo.
  sql(`insert into public.workout_plans (user_id, name) values (${lit(A())}, 'Push Pull')`)
  const plan = sql('select id from public.workout_plans')
  sql(`insert into public.workout_days (user_id, plan_id, name, position) values (${lit(A())}, ${lit(plan)}, 'Push', 0)`)
  const day = sql(`select id from public.workout_days where name = 'Push'`)
  sql(`insert into public.workout_day_exercises (user_id, day_id, catalog_id, position, sets, reps_min, reps_max, weights_kg, rest_seconds)
    select ${lit(A())}, ${lit(day)}, id, 0, 3, 8, 12, array[50.0], 90 from public.exercise_catalog where name_it = 'Panca piana con manubri'`)
  sql(`insert into public.workout_day_exercises (user_id, day_id, catalog_id, position, sets, reps_min)
    select ${lit(A())}, ${lit(day)}, id, 1, 2, 10 from public.exercise_catalog where name_it = 'Calf raise in piedi con manubri'`)

  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Europe/Rome' })
  await wire(ctx)
  const p = await ctx.newPage()
  const errs: string[] = []
  p.on('pageerror', (e) => errs.push(e.message))
  await login(p)

  await p.getByRole('link', { name: 'Palestra', exact: true }).click()
  await p.getByRole('link', { name: 'Inizia allenamento' }).click()
  await p.getByRole('button', { name: /^Push Pull/ }).click()
  await p.getByRole('button', { name: /^Push/ }).click()
  await p.getByRole('heading', { name: 'Push', level: 1 }).waitFor()
  check(sql('select count(*) from public.workout_sessions where ended_at is null') === '1', 'sessione creata')
  check(sql(`select string_agg(exercise_name || ':' || planned_sets, ',' order by position) from public.workout_session_exercises`) === 'Panca piana con manubri:3,Calf raise in piedi con manubri:2', 'istantanea di nome e serie previste')
  check(sql(`select count(*) from public.reminder_status where slot = 'workout'`) === '1', 'iniziare la sessione segna lo stato "workout" del giorno')
  check(sql(`select string_agg(coalesce(weight_kg::text, '-') || 'x' || reps, ',' order by set_number) from public.workout_sets s join public.workout_session_exercises e on e.id = s.session_exercise_id where e.position = 0`) === '50.0x8,-x8,-x8', 'serie precompilate dalla scheda (peso della prima, ripetizioni minime)')

  // Serie 1: valori proposti dalla scheda, si correggono e si spunta con un tocco (schermata Gym V2, ADR-098).
  const card = p.getByRole('region', { name: 'Serie da fare' })
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Panca piana con manubri')
  await expect(card.getByLabel('Peso (kg)')).toHaveValue('50')
  await card.getByLabel('Peso (kg)').fill('60,5')
  await card.getByLabel('Peso (kg)').blur()
  await card.getByLabel('Ripetizioni (rip.)').fill('9')
  await card.getByLabel('Ripetizioni (rip.)').blur()
  await card.getByRole('button', { name: 'Fatto', exact: true }).click()
  await expect.poll(() => sql(`select weight_kg || 'x' || reps || ':' || done from public.workout_sets s join public.workout_session_exercises e on e.id = s.session_exercise_id where e.position = 0 and set_number = 1`)).toBe('60.5x9:true')
  await expect.poll(() => sql(`select status from public.workout_session_exercises where position = 0`)).toBe('done') // spuntare una serie porta l’esercizio a "fatto"
  check(sql(`select completed_at is not null from public.workout_sets where done`) === 't', 'la serie fatta ha l’ora')
  await expect(p.getByRole('timer', { name: 'Recupero' })).toBeVisible() // il recupero parte dall'ora della serie
  await expect(card).toContainText('Serie 2 di 3')
  // La serie dopo riprende il peso appena usato (prima era vuota, la scheda dà solo il peso della prima).
  await expect(card.getByLabel('Peso (kg)')).toHaveValue('60,5')

  // Salta il secondo esercizio: resta nell'elenco, segnato.
  const list = p.getByRole('list', { name: 'Esercizi' })
  await list.getByRole('button', { name: 'Altro su Calf raise in piedi con manubri' }).click()
  await list.getByRole('button', { name: 'Salta l’esercizio' }).click()
  await expect.poll(() => sql(`select status from public.workout_session_exercises where position = 1`)).toBe('skipped')
  await expect(list).toContainText('Calf raise in piedi con manubri (saltato)')

  // Aggiungi un esercizio non previsto.
  await p.getByRole('button', { name: '+ Aggiungi un esercizio' }).click()
  await p.getByLabel('Cerca').fill('lat pulldown')
  await p.getByRole('button', { name: /^Lat machine/ }).first().click()
  await p.getByRole('button', { name: 'Chiudi' }).click()
  await expect.poll(() => sql('select count(*) from public.workout_session_exercises')).toBe('3')

  // Ricarica: tutto com'era.
  await p.reload()
  await p.getByRole('heading', { name: 'Push', level: 1 }).waitFor()
  await expect(list.locator(':scope > li')).toHaveCount(3)
  await expect(list.getByRole('button', { name: 'Serie 1 fatta: 60,5×9' })).toBeVisible()

  // Termina: l'avviso elenca i saltati e si può terminare lo stesso.
  await p.getByRole('button', { name: 'Termina allenamento' }).click()
  await expect(p.getByRole('region', { name: 'Termina allenamento' })).toContainText('Saltati: Calf raise in piedi con manubri')
  await p.getByRole('button', { name: 'Termina', exact: true }).click()
  await p.getByRole('region', { name: 'Riepilogo' }).waitFor()
  check(sql('select count(*) from public.workout_sessions where ended_at is not null') === '1', 'sessione terminata')
  check(sql('select status from public.workout_sessions where ended_at is not null') === 'completed', 'stato completato')
  await expect(p.getByRole('region', { name: 'Riepilogo' })).toContainText('1serie di lavoro')

  // Rinominare l'esercizio non cambia lo storico.
  sql(`insert into public.user_exercises (user_id, catalog_id, name) select ${lit(A())}, catalog_id, 'Nome nuovo' from public.workout_session_exercises where position = 0`)
  check(sql(`select exercise_name from public.workout_session_exercises where position = 0`) === 'Panca piana con manubri', 'l’istantanea non cambia dopo la rinomina')

  // Secondo allenamento: "ultima volta" e serie precompilate.
  await p.goto('http://localhost:4180/palestra/allenamento/nuovo')
  await p.getByRole('button', { name: /^Push Pull/ }).click()
  await p.getByRole('button', { name: /^Push/ }).click()
  await p.getByRole('heading', { name: 'Push', level: 1 }).waitFor()
  const card2 = p.getByRole('region', { name: 'Serie da fare' })
  await expect(card2.getByRole('heading', { level: 2 })).toHaveText('Nome nuovo') // il nome nuovo vale per la sessione nuova, non per la vecchia
  await expect(card2).toContainText('Ultima volta: 1×9 a 60,5 kg')
  await expect(card2.getByLabel('Peso (kg)')).toHaveValue('60,5')

  // Con un allenamento in corso non se ne inizia un altro.
  await p.goto('http://localhost:4180/palestra/allenamento/nuovo')
  await p.getByText('Hai già un allenamento in corso').waitFor()
  await p.getByRole('link', { name: 'Riprendi allenamento' }).click()
  await p.getByRole('heading', { name: 'Push', level: 1 }).waitFor()

  // Elimina (due tocchi): l'altro, terminato, resta.
  await p.getByRole('button', { name: 'Elimina questo allenamento' }).click()
  await p.getByRole('button', { name: /^Tocca ancora/ }).click()
  await p.getByRole('heading', { name: 'Palestra', level: 1 }).waitFor()
  check(sql('select count(*) from public.workout_sessions') === '1', 'eliminata solo la sessione in corso')

  // Elenco.
  await p.getByRole('navigation', { name: 'Navigazione palestra' }).getByRole('link', { name: 'Storico' }).click()
  await p.waitForURL(/\/palestra\/allenamenti$/)
  await expect(p.getByRole('link', { name: /Push/ })).toHaveCount(1)
  check(sql(`select count(*) from public.workout_sessions where user_id = ${lit(USERS.b!.id)}`) === '0', 'l’altro utente non ha sessioni')
  check(errs.length === 0, `nessun errore di pagina ${errs.join(' | ')}`)
  await b.close()
})
