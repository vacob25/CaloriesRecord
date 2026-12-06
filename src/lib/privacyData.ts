import type { ExportTable } from './exportData'

/**
 * Cosa contiene ogni tabella, in parole semplici, per la pagina Privacy (revisione #21).
 * `Record<ExportTable, string>` obbliga ad aggiungere qui una riga ogni volta che un'altra tabella entra nell'esportazione,
 * e l'esportazione è legata alle tabelle delle migrazioni da un test: una tabella nuova non può restare fuori dalla pagina.
 */
export const PRIVACY_DATA: Record<ExportTable, string> = {
  profiles:
    'Profilo: sesso, data di nascita, altezza, peso obiettivo, obiettivo scelto (massa, mantenimento o definizione) e ritmo del cut, sport, livello di attività, obiettivo d’acqua e parametri del calcolo.',
  foods: 'I tuoi cibi e le tue ricette, con valori nutrizionali, porzioni e quali sono preferiti.',
  recipe_items: 'Gli ingredienti delle tue ricette.',
  meal_slots: 'I nomi e l’ordine dei tuoi pasti, anche quelli che crei tu.',
  meal_entries: 'Il diario: cosa mangi, in che quantità, in quale pasto e in quale giorno.',
  weight_logs: 'Le tue pesate.',
  daily_targets: 'Il target di ogni giorno (calorie e macro) e il tipo di giorno: riposo o gli sport che hai fatto.',
  tdee_estimates: 'Le stime settimanali della ricalibrazione e le tue scelte (accettata o rifiutata).',
  water_entries: 'L’acqua che bevi, giorno per giorno.',
  drink_containers: 'I tuoi contenitori (per esempio la borraccia) con la loro capacità.',
  user_exercises: 'I tuoi esercizi di palestra: quelli che crei, le modifiche ai nomi e ai gruppi muscolari, le tue note e quali hai nascosto.',
  workout_plans: 'Le tue schede di allenamento: nome e se sono archiviate.',
  workout_days: 'I giorni delle tue schede: nome, giorno della settimana e ordine.',
  workout_day_exercises: 'Gli esercizi di ogni giorno della scheda: serie, ripetizioni, pesi per serie, recupero e note.',
  workout_sessions: 'I tuoi allenamenti: giorno, orario di inizio e fine, stato, pause, ultima attività, nome della scheda e del giorno, settimana del blocco, nota.',
  workout_session_exercises: 'Gli esercizi di ogni allenamento (nome, attrezzo e gruppi muscolari di quel momento), se fatti, saltati o da fare, e le note.',
  workout_sets: 'Le serie di ogni allenamento: tipo, peso, ripetizioni, RIR, nota, segnalazione di fastidio e se spuntate.',
  coach_programs: 'Le schede del tuo coach che importi da file: settimane, sedute, esercizi, note e indicazioni del blocco.',
  coach_checkins:
    'I check-in settimanali della scheda del coach: peso medio, energia, sonno, dolore (dove e quanto), performance, fatica delle sedute e note.',
  body_measurements: 'Le tue misure del corpo con la data (per ora la circonferenza vita).',
  coach_video_checks: 'Quali video richiesti dalla scheda del coach hai già mandato.',
  reminder_settings: 'I promemoria dei pasti: quali sono attivi e a che ora (nei giorni feriali e nel weekend).',
}
