# Architettura

Single-page app React servita come PWA. Nessun backend proprio: il browser parla direttamente con Supabase (protetto da RLS) e con Open Food Facts.

```
iPhone (Safari, PWA) ──► Vercel (file statici)
        │
        ├──► Supabase: Auth (email e password) + Postgres (RLS)
        └──► Open Food Facts: world.openfoodfacts.org (barcode, API v3.4)
             e search.openfoodfacts.org (ricerca per nome) — ADR-041
```

## Dipendenze
| Pacchetto | Scopo | Stato |
| --- | --- | --- |
| react, react-dom, vite, typescript | base | deciso |
| tailwindcss | stile | deciso |
| vite-plugin-pwa | manifest e service worker | deciso |
| @supabase/supabase-js | database e login | deciso (installato allo step 3) |
| recharts | grafici | deciso (installato allo step 7; caricato solo nelle schermate Peso e Statistiche) |
| vitest | test | deciso |
| @zxing/browser (+ @zxing/library, sua dipendenza obbligatoria) | barcode da fotocamera | deciso (installato allo step 8; caricato solo nello scanner) |
| react-router-dom | navigazione tra schermate | deciso (ADR-006) |
| @tanstack/react-query | cache e stato dei dati server | deciso (ADR-007, installato allo step 4) |
| zod | validazione di input e risposte API | deciso (ADR-008, installato allo step 3) |
| @vitejs/plugin-react, @tailwindcss/vite | plugin di build per React e Tailwind v4 | deciso (step 2) |
| oxlint | lint (comando `npm run lint`) | deciso (ADR-016) |
| @playwright/test, axe-core | test end-to-end e controllo di accessibilità (`npm run test:e2e`) | deciso (ADR-078); **solo di sviluppo**, versioni bloccate, non entrano nel pacchetto dell'app |
| @fontsource-variable/plus-jakarta-sans | font servito dall'app, non da Google | deciso (ADR-017) |

Non aggiungere altro senza motivarlo all'utente.

## Struttura cartelle
I test unitari stanno accanto al file che provano (`x.test.ts`). Elenco ad alto livello: per i dettagli basta `ls`.
```
src/
  lib/            logica pura, senza React né Supabase (testata)
    nutrition.ts  targets.ts      BMR, mantenimento, target del giorno, macro, ritmo stimato (§2)
    weight.ts  weightText.ts      media mobile, pendenza, promemoria, testi del peso
    recalibration.ts              proposta di ricalibrazione (§7)
    stats.ts  period.ts           statistiche e periodi settimana/mese
    dates.ts                      giorno locale Europe/Rome
    meals.ts  search.ts           pasti, recenti, quantità proposta, ricerca senza accenti
    portions.ts  water.ts         porzioni casalinghe, acqua
    goals.ts  sports.ts  sportEnergy.ts   obiettivo e ritmo, sport personali e tipi di giorno, calorie per sport (ADR-066, 073, 075)
    mealSlots.ts  viewDay.ts  tutorial.ts   pasti su misura, giorno mostrato in Oggi e swipe, passi del tutorial
    foodValidation.ts  recipeValidation.ts  profileValidation.ts   validazione dei moduli (§9, §10)
    openFoodFacts.ts  catalog.ts  conversione e validazione di OFF e del catalogo
    rateLimit.ts  auth.ts  numbers.ts  labels.ts   limiti OFF, login/registrazione/pulizia storage, numeri, etichette
    exportData.ts                         esportazione dei propri dati e conferma eliminazione (step 18)
    constants.ts                  tutte le costanti di dominio
    __fixtures__/                 risposta OFF inventata per i test
  data/           accesso ai dati (unico posto che conosce Supabase/OFF)
    supabase.ts  env.ts           client e variabili d'ambiente
    auth.ts  authErrors.ts  dbErrors.ts   login, registrazione, uscita ed errori in italiano
    account.ts                            esporta i miei dati, elimina account (step 18)
    foods.ts  meals.ts  mealSlots.ts  profile.ts  weights.ts  targets.ts  recalibration.ts  water.ts
    openFoodFacts.ts  barcode.ts  chiamate a OFF; codice a barre: prima i propri cibi, poi OFF
    queries.ts                    hook TanStack Query condivisi (useFoods, useEntries, …) e chiavi della cache
    types.ts                      tipi delle righe del database
    catalog/ingredienti.json      catalogo degli ingredienti (ADR-050), con il suo test
    catalog/piatti.json           piatti comuni calcolati dagli ingredienti (ADR-072), con il suo test
  features/       una cartella per area, con componenti e hook propri
    today/  add-meal/  foods/  weight/  stats/  profile/  auth/  privacy/
  components/     UI condivisa: SheetFrame, GramsSheet, ConfirmButton, FavoriteButton, Field, Icon,
                  MacroBar, MealPicker, OfflineBanner, PasswordField, Ring, ScreenHeader, SportsFields, States, Toast,
                  CategoryIcon, WaterIcon, WeightChart, WeightPill, ui.ts, useToday.ts
  app/            router, layout, provider, guardie delle rotte, barra di navigazione, avviso di aggiornamento, tutorial a popup (`tour.tsx`, `TourPopup.tsx`)
  styles/         tailwind e token (index.css)
supabase/
  migrations/     SQL numerati (001-010; vedi DATA_MODEL.md). Le nuove iniziano con `begin;` e finiscono con `commit;`: o passano tutte o nessuna
  checks/         rls_two_users.sql (verifica RLS con due utenti) e no_session.sh (API senza sessione), SECURITY.md
tests/e2e/        test end-to-end con Playwright e Supabase simulato (ADR-078)
docs/
```

## Regole di livello
1. `lib/` non importa da `data/`, `features/` o React. Riceve dati, restituisce dati.
2. Solo `data/` parla con la rete. I componenti non chiamano mai `supabase` direttamente.
3. Un componente di `features/x` non importa da `features/y`: ciò che è condiviso va in `components/` o `lib/`.
4. Nessuna formula nei componenti. Se serve un numero calcolato, c'è una funzione in `lib/` con test.
5. Le risposte di Open Food Facts si validano e si convertono in un tipo interno prima di usarle: non fidarti dei campi (possono mancare o essere sbagliati).

## Flusso dati
- Lettura: componente → hook (`useEntries(date)` in `data/queries.ts`) → `data/meals.ts` → Supabase. Cache per chiave `[tabella, data]`. Gli hook usati da più feature stanno in `data/queries.ts` (regola 3: una feature non importa da un'altra).
- All'uscita (logout) la cache di TanStack Query si svuota: nessun dato dell'utente resta in memoria.
- Scrittura: componente → mutation → `data/…` → invalida le chiavi toccate. Aggiornamento ottimistico solo sulla cancellazione di una voce pasto (sparisce subito, torna se il server dà errore). L'aggiunta non è ottimistica: dopo il salvataggio compare l'avviso "Aggiunto · Annulla". Le scritture del diario (voci pasto, acqua, contenitori) hanno un id deciso dall'app (`data/ids.ts`) e si inseriscono con `data/insertOnce.ts`: ripetere lo stesso salvataggio non crea doppioni (ADR-079). Senza rete restano in attesa e partono da sole; il banner lo dice.
- Il target del giorno si legge da `daily_targets`; se manca per quella data si crea (vedi DOMAIN_RULES.md, "Target del giorno") copiando i parametri del profilo.

## PWA e iPhone (limiti reali)
- Si installa da Safari: Condividi → "Aggiungi alla schermata Home". Serve HTTPS (Vercel lo dà).
- Manifest: `display: standalone`, `lang: it`, icone 192 e 512 (anche maskable), `apple-touch-icon` 180 px, `theme_color: #1A7F5A`. Aggiungere i meta `apple-mobile-web-app-capable` e `viewport-fit=cover`; gestire le safe area (`env(safe-area-inset-*)`) per notch e barra in basso.
- Il service worker mette in cache solo la shell dell'app (file del build: JS, CSS, HTML, icone, font). Il catalogo `ingredienti.json` si carica solo quando serve (`import()` dinamico, scheda Catalogo o ricerca) ma, essendo un file del build, è nel precache come gli altri. Dati e calcoli richiedono rete: se manca, mostrare un messaggio chiaro, non fingere. Nessuna modalità offline in v1.
- Fotocamera: `getUserMedia` richiede un gesto dell'utente (tap) e HTTPS; sul `<video>` servono `playsinline` e `muted`. Va provata su iPhone vero, non solo sul simulatore.
- Gli aggiornamenti del service worker su iOS arrivano al riavvio dell'app: prevedere un avviso "nuova versione disponibile" (`registerType: 'prompt'`).
- iOS può cancellare i dati locali dei siti poco usati: nessun dato importante solo in localStorage. In locale solo preferenze (es. ultimo pasto scelto).
- Login: email e password nell'app (ADR-028), con Portachiavi iCloud; mai link magico. Il codice OTP (ADR-014) è rinviato allo step 12. Su iOS l'app installata ha uno storage separato da Safari (problema noto di WebKit): un link nella mail si aprirebbe in Safari e accederebbe lì, non nella PWA (ADR-014).
- Notifiche e widget: fuori scope in v1.

## Errori e stati
Ogni schermata gestisce tre stati: caricamento (scheletro), errore (messaggio + riprova), vuoto (invito all'azione). Gli errori di rete non cancellano mai ciò che l'utente stava scrivendo.

## Notifiche push (Fase 1, ADR-086)
`lib/push.ts` (pura: chiave, subscription, stato), `data/push.ts` (browser + Supabase), `features/profile/NotificationsSection.tsx`. Il service worker generato da vite-plugin-pwa carica `public/push-handler.js` con `workbox.importScripts` (gestori `push` e `notificationclick`): resta `generateSW`, niente `injectManifest`. La Edge Function sta in `supabase/functions/send-test-push/`, la logica testabile in `supabase/functions/_shared/sendTestPush.ts`. Le funzioni si distribuiscono con la CLI di Supabase usata via `npx`, non come dipendenza.

### Promemoria dei pasti (Fase 2, ADR-087)
`lib/reminders.ts` (pura: orari a passi di 5 minuti, orari suggeriti, proposta di sospendere), `data/reminders.ts` (impostazioni e storico, solo righe proprie), `features/profile/RemindersSettings.tsx` (dentro la sezione Notifiche, visibile quando le notifiche sono attive su questo dispositivo). Lato server: migrazione 012 (tre tabelle, `due_reminders`, `verify_cron_secret`, trigger "pasto registrato"), `supabase/setup/reminders_cron.sql` (pg_cron + pg_net + Vault, a mano) e la Edge Function `supabase/functions/send-reminders/` con la logica testabile in `_shared/sendReminders.ts` e `_shared/deliverPush.ts` (condivisa con la notifica di prova).

### Libreria esercizi (Fase 3, ADR-089)
`lib/exercises.ts` (pura: unione catalogo + copia personale, ricerca, filtri, validazione, cosa salvare dopo una modifica), `data/exercises.ts` (catalogo e righe personali), `features/gym/` (`GymScreen`, `ExercisesScreen`, `ExerciseScreen`, `ExerciseFormScreen`). Percorsi: `/palestra`, `/palestra/esercizi`, `/palestra/esercizi/nuovo`, `/palestra/esercizi/:key` e `/…/:key/modifica`; la chiave è `c:<id catalogo>` finché non esiste una copia personale, poi `u:<id>`. Il catalogo si scarica una volta (circa 110 KB) e resta in cache 10 minuti. Importazione: `scripts/exercises/` (glossario, mappature, `build.mjs`), fuori dal build dell'app; test in `scripts/exercises/lib.test.ts`.

### Schede di allenamento (Fase 4, ADR-090)
`lib/workoutPlans.ts` (pura: validazione, ripetizioni "10" o "8-12", pesi, recupero "1:30", riordino, esercizi divisi per gruppo muscolare, esercizio "effettivo" di una riga), `data/workoutPlans.ts`, hook `useWorkoutPlans/usePlan/useWorkoutActions` in `data/queries.ts` (le modifiche agli esercizi di scheda sono ottimistiche). Schermate in `features/gym/`: `PlansScreen`, `PlanFormScreen`, `PlanScreen`, `PlanDayScreen` (con `ExercisePicker` e `PlanExerciseCard`). Percorsi: `/palestra/schede`, `/palestra/schede/nuova`, `/palestra/schede/:planId`, `/palestra/schede/:planId/giorno/:dayId`.
`lib/workoutSession.ts` (pura: costruzione della sessione dalla scheda, precompilazione "ultima volta", funzioni che modificano serie/esercizi, cronometri da timestamp, riepilogo) e `data/useSessionEditor.ts` (cache come fonte, modifica ottimistica e salvataggio in coda ordinata); schermate in `features/gym/` (Start/Session/Sessions); `useWakeLock`.
`lib/coachProgram.ts` (pura: schema zod del file della scheda del coach, settimana di oggi, avanzamento, prossima seduta, esercizio nella settimana scelta con varianti e scarico, volume, ricerca), `data/coachPrograms.ts` (tabella `coach_programs` + copia in `localStorage` per l'uso senza rete), schermate in `features/coach/`. Parte B (ADR-094): `lib/coachCheckin.ts` (pura: media del peso della settimana, controllo del modulo, testo per WhatsApp, giorno della misura) e `data/coachCheckins.ts` (check-in, misure della vita, spunte dei video). Modalità Palestra (ADR-096): `features/gym-mode/` (`GymLayout`, `GymHome`, `GymNav`, `gymNav.ts`, `gymTransition.ts` con l'onda d'ingresso/uscita, `ActiveWorkoutBar`, `ui.tsx`); le rotte `/palestra/*` stanno sotto `GymLayout`. Allenamento attivo (ADR-098): `lib/workoutFlow.ts` (sequenza serie e superserie, recupero, tempo, riordino, sostituzione), `lib/progression.ts` (doppia progressione, `KG_STEP`), `features/gym-mode/{ActiveWorkout,CurrentSetCard,RestBar,TempoGuide,WorkoutSummary,planInfo,useCues}`. Progressi (ADR-101): `lib/progress.ts` (serie per esercizio, doppia progressione, aderenza, slittamento, segnali, report, CSV) e `features/gym-mode/progress/{Overview,Exercises,Signals,More,BlockTest,LineChart,useProgressData,share}`. Mappa del corpo (ADR-100): `lib/bodyMap.ts`, `features/gym-mode/{BodyMap,BodyMapPanel,HomeBodyMap}`, `listCompletedSessions` in `data/workoutSessions.ts`. Chiusura automatica (ADR-099): `lib/autoClose.ts`, `features/gym-mode/{useAutoClose,DraftBanner}`; dal prompt 7 il controllo sta nella lettura dell'allenamento aperto (`getActiveSession` + `useActiveSession`), una richiesta sola. Impostazioni della palestra (ADR-102): `lib/gymSettings.ts` (pura), `data/gymSettings.ts` (localStorage `caloriesrecord.gymSettings`, `useGymSettings`/`getGymSettings`), `features/gym-mode/GymSettingsScreen.tsx` su `/palestra/impostazioni`. Parte C (ADR-095): `lib/coachWorkout.ts` (pura: da seduta e settimana a esercizi, serie, ripetizioni, recupero e nota di prescrizione; ricerca dell'esercizio per nome), `data/coachWorkout.ts` (crea gli esercizi mancanti e salva l'allenamento), `features/gym/CoachStart.tsx` (scelta di settimana e seduta in Inizia allenamento, che accetta `?scheda=&sett=&seduta=`). Percorsi: `/palestra/scheda-coach` e `/palestra/scheda-coach/:id?tab=&sett=&seduta=` (ADR-093).

## Variabili d'ambiente
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (la chiave publishable `sb_publishable_…`; le vecchie chiavi `anon`/`service_role` sono deprecate da Supabase entro fine 2026). Facoltativa: `VITE_VAPID_PUBLIC_KEY` (notifiche). Nient'altro. Elenco in `.env.example`, valori solo in `.env.local` (ignorato da git) e nelle impostazioni di Vercel.
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (la chiave publishable `sb_publishable_…`; le vecchie chiavi `anon`/`service_role` sono deprecate da Supabase entro fine 2026) e `VITE_PRIVACY_CONTACT` (il contatto mostrato nella pagina Privacy, ADR-065: sta nelle variabili di Vercel, mai nel repo). Nient'altro. Elenco in `.env.example`, valori solo in `.env.local` (ignorato da git) e nelle impostazioni di Vercel.
