# Gym V2 · documento finale

Riepilogo dei 7 prompt della modalità Palestra (ADR-096 … ADR-102), come preparare il Blocco 2 e cosa resta aperto. Dati e numeri qui sono solo quelli del profilo e della scheda **fittizi** (regola 9).

## Cosa è cambiato

| Prompt | Cosa | ADR |
| --- | --- | --- |
| 1 | Modalità Palestra: layout a parte, tema scuro sugli stessi token, barra Home · Progressi · Scheda · Storico, onda d'ingresso (View Transitions), mini-barra "Allenamento in corso" | 096 |
| 2 | Motore: stato della sessione, ultima attività (trigger), pause, superserie, legame col piano, RIR/nota/dolore per serie; migrazione 021 (solo aggiunte, applicata il 06/12/2026 con backup) | 097 |
| 3 | Allenamento attivo: domanda "partita", serie con un tocco, recupero da orari, superserie alternate, guida del tempo, doppia progressione, record, sostituzione, riordino, pausa, riepilogo | 098 |
| 4 | Chiusura automatica dell'allenamento dimenticato → bozza da confermare | 099 |
| 5 | Mappa del corpo fronte/retro sul target settimanale della scheda | 100 |
| 6 | Progressi: blocco, esercizi con grafici, segnali dal piano, bilanciamento, report, CSV | 101 |
| 7 | Impostazioni, stati, accessibilità, prestazioni, e2e, privacy, questo documento | 102 |

**Prompt 7 in dettaglio**
- Impostazioni (`/palestra/impostazioni`, icona accanto alla X): chiusura automatica 2/3/4/6 ore, +15/30/60 s, suono, vibrazione, animazioni, schermo acceso, gradino del carico per attrezzo. Restano sul telefono, si cancellano all'uscita.
- Una richiesta in meno all'apertura: allenamento aperto e chiusura automatica nella stessa lettura.
- Serie successiva che riprende peso e ripetizioni quando è vuota.
- Caricamento/errore in Home Palestra e Progressi (prima mostravano "Nessuna scheda" mentre caricavano).
- Chip delle serie a 44 px e nome per VoiceOver uguale al testo visibile; mini-barra che non conta le pause; "è finito domenica…" (prima "il domenica").
- e2e: nuovo `step47-gym-v2`; aggiornati 31, 34, 36, 37 e accessibilità (erano rotti dai prompt 1-4 e la CI non era ancora girata su questi commit).

## Come estendere al Blocco 2

1. **Un file nuovo, un `id` nuovo.** Copia il JSON del Blocco 1 e cambia `id` (es. `blocco2-…`), `title`, `startDate`, `endDate`, `weeksCount`, `weeks`. Con lo stesso `id` il blocco 1 verrebbe **sostituito**. L'app usa come "scheda attuale" quella con la `startDate` più recente: importato il Blocco 2, Home, Progressi e mappa passano da soli al nuovo.
2. **Nomi degli esercizi.** Lo storico ("ultima volta", grafici, record, progressione) segue l'esercizio di libreria, trovato per **nome esatto** (ADR-095). Stesso nome nel Blocco 2 = storico continuo; nome diverso = esercizio nuovo. Gli `id` degli esercizi nel file possono cambiare tra blocchi, i nomi no se vuoi continuità.
3. **Tutti i numeri stanno nel file**, nulla nel codice: `sets`, `reps`, `rir`, `rest`, `tempo`, `superset`, `alternative`, `weeklyTargets` (mappa del corpo), `matchRules` (partita), `blockTest` (`exerciseIds`, `fromWeek`, `toWeek`), `signals` (`sleepLowHours`, `fatigueHigh`), `shifts` (slittamenti). Un campo facoltativo assente = la funzione relativa non compare.
4. **Prima di importare:** prova il file nell'app (Scheda → Importa): lo schema zod rifiuta campi sbagliati con un messaggio. Il file vero resta fuori dal repo (`private/`).
5. **Gradini del carico** (+2,5 kg ecc.) sono impostazioni del telefono, non del file: se il coach ne indica di diversi, cambiali in Impostazioni.

## Problemi noti e decisioni aperte

- **kg/lb non fatto.** Il prompt lo chiede, ma `CLAUDE.md` fissa le unità in kg e la scheda è in kg: va deciso esplicitamente.
- **Testo dinamico iOS:** i testi sono in px; Safari ingrandisce con lo zoom, ma la PWA installata non ha il menu "aA" e non segue "Dimensioni testo" di iOS. Passare a `rem` + `-apple-system-body` è un lavoro su tutta l'app.
- **Segnali solo ad app aperta:** fine recupero e chiusura automatica scattano quando l'app è aperta o torna in primo piano (niente notifiche locali in una PWA; nessuna vibrazione su iPhone).
- **Coda dei salvataggi in memoria:** senza rete le modifiche aspettano e partono al ritorno, ma se l'app viene chiusa mentre è offline quelle non ancora inviate si perdono.
- Da decidere (dai prompt precedenti): soglia di "fatica alta" (non nel PDF), banda del peso fermo 0,10 kg/sett., gradini predefiniti del carico, interruttore "Relativo" della mappa, destra/sinistra e correlazioni (non fatti).
- e2e in locale: 7 file non palestra (06, 09, 10, 24, 26, 32, 33) falliscono anche su `main` con il browser di questa macchina (versione diversa da quella della CI); in CI su `main` passano.

## Checklist QA

Esito: ✅ verificato · 🧪 coperto da test automatico · 📱 da provare sull'iPhone · ❌ non fatto.

| Voce | Esito | Come |
| --- | --- | --- |
| Animazioni senza scatti su telefono medio-basso | 📱 | Solo `opacity`/`transform`/`clip-path` (niente layout); da provare su un iPhone vecchio |
| "Riduci movimento" rispettato | ✅ | Ogni animazione palestra ha la regola `prefers-reduced-motion`; transizione → dissolvenza |
| Ingresso breve alle rientrate (< 60 s) | 🧪 | `gymNav.test` (`entryDuration`) |
| Interruttore animazioni | ✅ | `data-motion="off"` spegne animazioni e transizioni; `gymSettings.test` (`animationsOff`) |
| Suono e vibrazione disattivabili | ✅ | `beep()` legge le impostazioni; vibrazione solo `navigator.vibrate?.()` |
| Soglia di chiusura automatica | 🧪 | `autoClose.test` (2 e 6 ore), `step47` (6 ore resta aperto, 3 ore bozza) |
| Unità kg/lb | ❌ | In contrasto con le regole del progetto, da decidere |
| Timer: +N s configurabile | ✅ | Pulsante "+15/30/60 s" dalle impostazioni |
| Gradino del carico per attrezzo | 🧪 | `gymSettings.test`, `progression.test` (gradino dalle impostazioni) |
| VoiceOver: nomi e ruoli | 🧪 / 📱 | axe su tutte le schermate palestra; ascolto reale con VoiceOver da fare |
| TalkBack | 📱 | Nessun Android in prova |
| Aree toccabili ≥ 44 px | 🧪 | `accessibilita.e2e` (trovati e corretti chip delle serie e "Note e perché") |
| Contrasto WCAG AA | 🧪 | axe (`color-contrast`) su tema scuro, Progressi, mappa, impostazioni |
| Dimensioni testo dinamiche | ❌ / 📱 | Vedi problemi noti; a 320 px nessuno scorrimento orizzontale (verificato) |
| Stato vuoto | ✅ | Nessuna scheda, nessun allenamento, grafico con una misura, nessun segnale |
| Stato errore | ✅ | `ErrorState` con Riprova in Home, Progressi, mappa; "Non salvato" nell'allenamento |
| Offline | 🧪 | `OfflineBanner` anche in palestra; `offline.e2e`, `step26` |
| Caricamento | ✅ | Scheletri in Home e Progressi, "Carico gli allenamenti…" nella mappa |
| e2e avvio → serie → superserie → pausa → kill → ripresa | 🧪 | `step47` (1° test) |
| e2e auto-chiusura → conferma | 🧪 | `step47` (2° test) |
| e2e migrazione da dati vecchi | 🧪 | `step47` (3° test: 021 su database con righe di prima) |
| Foto e misure private | ✅ | Foto: l'app non ne ha. Misure (`body_measurements`): RLS, esportazione, pagina Privacy |
| Nessun dato inviato a terzi | ✅ | Palestra: solo Supabase; report e CSV escono solo dal foglio di condivisione |
| Log senza dati personali | ✅ | Nessun `console.*` nel codice dell'app |
| Riprendere dopo app chiusa a metà serie | 🧪 / 📱 | `step47`; da provare con il vero kill da multitasking |
| Timer con app in secondo piano 5 min | 📱 | Calcolato da orari (regge per costruzione) |
| Typecheck, lint, test, build | ✅ | Passano tutti |
