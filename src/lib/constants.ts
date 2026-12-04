/**
 * Costanti di dominio (docs/DOMAIN_RULES.md). Un solo posto per i numeri:
 * mai valori magici sparsi nel codice.
 */

/** kcal per grammo di macronutriente (§3). */
export const KCAL_PER_G_PROTEIN = 4
export const KCAL_PER_G_CARBS = 4
export const KCAL_PER_G_FAT = 9

/** Validazione degli input (§9). */
export const GRAMS_MAX = 5000
export const KCAL_100G_MAX = 900
export const MACRO_100G_MAX = 100
/** Tolleranza sulla somma dei macro per 100 g: 1%. */
export const MACRO_SUM_TOLERANCE = 0.01
/** Oltre questa differenza tra kcal dichiarate e kcal dai macro si avvisa (non si blocca). */
export const KCAL_MISMATCH_WARNING = 0.2

/** Passo dei pulsanti − / + sui grammi (DESIGN.md, Aggiungi pasto). */
export const GRAMS_STEP = 10
/** Grammi proposti per un cibo mai registrato e senza porzione (i valori sono per 100 g). */
export const DEFAULT_GRAMS = 100

/**
 * Pasto proposto in base all'ora locale (DESIGN.md: "default: in base all'ora").
 * Fasce scelte allo step 5 (ADR-033), da confermare con l'uso: [ora di inizio, pasto].
 */
export const MEAL_BY_HOUR = [
  [0, 'snack'],
  [5, 'breakfast'],
  [10, 'morning_snack'],
  [12, 'lunch'],
  [15, 'snack'],
  [18, 'dinner'],
  [23, 'snack'],
] as const

/** Durata dell'avviso "Aggiunto · Annulla" (DESIGN.md: "per alcuni secondi"). */
export const UNDO_SECONDS = 6

/** Mifflin-St Jeor (DOMAIN_RULES §1). */
export const BMR_SEX_OFFSET = { male: 5, female: -161 } as const

/** Il target si arrotonda al multiplo di 10 kcal più vicino (§2). */
export const TARGET_ROUNDING_KCAL = 10
/** Avviso (non blocco) se il surplus supera il 20% (§2). */
export const SURPLUS_WARNING_PCT = 0.2
/** Avviso se i carboidrati scendono sotto 3 g/kg (§3). */
export const MIN_CARBS_G_PER_KG = 3

/** Peso (§4, §9). */
export const WEIGHT_MIN_KG = 30
export const WEIGHT_MAX_KG = 250
export const MOVING_AVERAGE_DAYS = 7
export const MOVING_AVERAGE_MIN_LOGS = 4
export const SLOPE_WINDOW_DAYS = 28
export const SLOPE_MIN_LOGS = 10
/** Salto dal giorno prima oltre il quale si chiede conferma (§9). */
export const WEIGHT_JUMP_CONFIRM_KG = 2

/**
 * Check-in della scheda del coach (ADR-094). "Peso a digiuno 3 mattine": il peso medio del check-in è la media delle
 * ultime 3 pesate della settimana, come scritto nella scheda.
 */
export const CHECKIN_WEIGHT_MORNINGS = 3
/** Limiti di buon senso (non obiettivi) per la circonferenza vita e le ore di sonno: servono solo a respingere errori di battitura. */
export const WAIST_MIN_CM = 40
export const WAIST_MAX_CM = 200
export const SLEEP_MAX_HOURS = 24

/** Dati personali (§10, ADR-038). */
export const HEIGHT_MIN_CM = 100
export const HEIGHT_MAX_CM = 250
export const AGE_MIN_YEARS = 14
export const AGE_MAX_YEARS = 100

/** Limiti di Open Food Facts per IP/utente (documentazione ufficiale, ADR-041). */
export const OFF_PRODUCT_READS_PER_MINUTE = 15
export const OFF_SEARCHES_PER_MINUTE = 10

/** Giorno "rispettato" (§5): 0,95 · target ≤ kcal ≤ 1,10 · target (costanti, si cambiano qui). */
export const RESPECTED_MIN_RATIO = 0.95
export const RESPECTED_MAX_RATIO = 1.1

/** Ricalibrazione (DOMAIN_RULES §7). */
export const ENERGY_PER_KG = 7700
export const RECAL_WINDOW_DAYS = 28
export const RECAL_MIN_DAYS = 21
export const RECAL_MIN_REGISTERED_SHARE = 0.8
/** Un giorno conta come registrato se ha almeno il 50% del suo target in kcal. */
export const RECAL_REGISTERED_MIN_TARGET_SHARE = 0.5
export const RECAL_MIN_WEIGHTS = 10
/** Banda del ritmo voluto (kg/settimana): dentro, nessuna proposta. */
export const RECAL_BAND_MIN = 0.2
export const RECAL_BAND_MAX = 0.4
/** Oltre questo ritmo si avvisa che l'eccesso è soprattutto grasso. */
export const RECAL_FAT_WARNING_KG_WEEK = 0.5
/** La proposta resta entro ±5% del mantenimento attuale. */
export const RECAL_MAX_CHANGE = 0.05

/** Promemoria del peso dopo questi giorni senza pesate, e ampiezza del riepilogo (ADR-047, scelta dell'utente). */
export const WEIGHT_REMINDER_DAYS = 5
/** Step 17 (richiesta dell'utente): il promemoria in Oggi compare ogni giorno finché non ti pesi. */
export const WEIGHT_DAILY_REMINDER_DAYS = 1

/** Acqua (ADR-049). Massimo per singola aggiunta e per contenitore, come il vincolo del database. */
export const WATER_ML_MAX = 5000
/** Obiettivo acqua: solo un limite contro gli errori di battitura, non un consiglio (il valore lo sceglie l'utente). */
export const WATER_GOAL_MAX_L = 10
export const CONTAINER_NAME_MAX = 30

/** Peso cotto di una ricetta: nessun tetto di dominio (ADR-031), solo il limite tecnico della colonna numeric(8,1). */
export const COOKED_WEIGHT_MAX_G = 999999.9
/** §2: avviso (non blocco) se il ritmo stimato dai parametri supera +0,5 kg/settimana. */
export const GAIN_RATE_WARNING_KG_WEEK = 0.5
/** Ritmo voluto del bulk (CLAUDE.md): +0,20 / +0,35 kg a settimana. Diverso dalla banda di tolleranza della ricalibrazione (§7). */
export const TARGET_RATE_MIN_KG_WEEK = 0.2
export const TARGET_RATE_MAX_KG_WEEK = 0.35
/** Step 17: cronologia degli "Alimenti recenti" (Cibi e Aggiungi pasto), scelta dell'utente. */
export const RECENT_FOODS_LIMIT = 8

// ─── Obiettivi (step 19, ADR-066) ───────────────────────────────────────────
/**
 * Cut: ritmo di perdita in % del peso a settimana. Intervallo 0,5-1,0% dalla letteratura sulla perdita di grasso
 * con allenamento di forza (Helms et al. 2014; ISSN diets and body composition 2017); 0,7% è il ritmo del gruppo
 * "lento" di Garthe et al. 2011, che ha conservato la massa magra. Più si è magri, più conviene il ritmo lento.
 */
export const CUT_RATE_MIN_PCT_WEEK = 0.005
export const CUT_RATE_STEADY_PCT_WEEK = 0.007
export const CUT_RATE_MAX_PCT_WEEK = 0.01
/** Mantenimento: il peso è "stabile" se varia meno di ±0,10 kg a settimana (proposta da confermare con l'uso). */
export const MAINTAIN_BAND_KG_WEEK = 0.1
/** Sotto questa età il cut è consentito solo con un avviso che consiglia di sentire un medico. */
export const ADULT_AGE_YEARS = 18
/** Sport personali: al massimo 2, così i tipi di giorno restano Riposo, A, B, A + B (come prima: Palestra / Calcio). */
export const SPORTS_MAX = 4
export const SPORT_NAME_MAX = 24

/** Pasti su misura (step 20): quanti al massimo e quanto può essere lungo il nome. */
export const MEAL_SLOTS_MAX = 8
export const MEAL_NAME_MAX = 20

/** Quanti giorni indietro si può registrare un pasto dimenticato (step 20). */
export const BACKFILL_MAX_DAYS = 14

/**
 * Per quanto tempo i dati che cambiano solo con le scritture di questa app (profilo, pasti, contenitori, cibi, pesate,
 * target) si considerano freschi: ogni loro scrittura li invalida, quindi non serve riscaricarli a ogni ritorno nell'app.
 */
export const QUERY_STALE_LONG_MS = 10 * 60_000

/** Porzioni casalinghe (step 14): lunghezza del nome e passo del numero di porzioni (anche "mezzo"). */
export const PORTION_NAME_MAX = 40
export const PORTION_COUNT_STEP = 0.5

/** Swipe tra i giorni di Oggi: distanza minima (px) e quanto deve prevalere l'orizzontale sul verticale. */
export const SWIPE_MIN_PX = 60
export const SWIPE_DOMINANCE = 1.5

/** Settimane di uso dopo le quali la ricalibrazione corregge la stima di partenza (21 giorni = 3 settimane). */
export const RECAL_MIN_WEEKS = RECAL_MIN_DAYS / 7

/** Sotto questa differenza (kg) il peso si considera stabile o l'obiettivo raggiunto. */
export const WEIGHT_STABLE_KG = 0.05
