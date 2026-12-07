# Piano di sviluppo

Regola: uno step alla volta. Alla fine di ogni step Claude Code si ferma, elenca cosa è stato fatto, cosa va provato sull'iPhone e cosa non è stato fatto. Si passa al successivo solo dopo conferma dell'utente. Ogni step è un branch o almeno uno o più commit con messaggio chiaro.

**Criteri validi per tutti gli step:** `typecheck`, `lint`, `test`, `build` passano; nessun segreto in git (`docs/SECURITY.md`); l'app si apre dall'icona sulla schermata Home dell'iPhone.

| # | Step | Stato |
| --- | --- | --- |
| 1 | Design | fatto |
| 2 | Setup, PWA, deploy | fatto |
| 3 | Database e login | fatto (8/10/2026: login con password nella PWA installata, Esci e rientro, riapertura; da annotare: sessione dopo 1 giorno e 1 settimana) |
| 4 | Cibi e ricette | in prova (fatto e provato contro Postgres + PostgREST locali; manca: migrazione 002 su Supabase e prova sull'iPhone) |
| 5 | Registro pasti | in prova (fatto e provato contro Postgres + PostgREST locali; manca: prova sull'iPhone) |
| 6 | Target e macro | in prova (fatto e provato contro Postgres + PostgREST locali; manca: prova sull'iPhone) |
| 7 | Peso | in prova (fatto e provato contro Postgres + PostgREST locali; manca: prova sull'iPhone) |
| 8 | Open Food Facts e barcode | in prova (fatto; provato con OFF simulato e fotocamera finta con un vero EAN-13; manca: 5 prodotti reali con l'iPhone, anche con poca luce) |
| 9 | Statistiche | in prova (fatto e provato contro Postgres + PostgREST locali con una settimana calcolata a mano; manca: prova sull'iPhone) |
| 10 | Ricalibrazione | in prova (fatto e provato contro Postgres + PostgREST locali; manca: conferma di ADR-044 e uso reale di qualche settimana) |
| 11 | Rifinitura e uso reale | in corso (parte tecnica fatta: accessibilità 0 violazioni, aree ≥ 44 px, banner offline, npm audit pulito; mancano: icona e avvio definitivi, 2 settimane di uso reale) |
| 12 | Login con codice OTP | superato da ADR-064 (password definitiva; codici via email solo se un giorno si compra un dominio) |
| 13 | Peso più visibile e promemoria | in prova (fatto e provato contro Postgres + PostgREST locali; manca: prova sull'iPhone) |
| 14 | Porzioni casalinghe e liquidi in ml | in prova (fatto e provato contro Postgres + PostgREST locali; manca: migrazione 003 su Supabase e prova sull'iPhone) |
| 15 | Acqua | in prova (fatto e provato contro Postgres + PostgREST locali; manca: migrazione 003 su Supabase e prova sull'iPhone) |
| 16 | Catalogo di ingredienti mediterranei | in prova (195 voci CREA importate e validate; manca: prova sull'iPhone e le voci non trovate: uva, vitello, zucchero, tè, più quelle assenti dal CREA come bulgur, edamame, semi, patata dolce) |
| 17 | Snack, acqua a contatori, peso giornaliero, Cibi con preferiti | in prova (fatto e provato contro Postgres + PostgREST locali; manca: migrazione 004 su Supabase e prova sull'iPhone) |
| 18 | Tester invitati: registrazione, privacy, esporta, elimina account | in prova (fatto e provato contro Postgres + PostgREST locali con la hook vera; manca: migrazione 005 e impostazioni in Supabase, prova sull'iPhone) |
| 19 | Obiettivo (massa, mantenimento, definizione), sport personali, tutorial | in prova (fatto e provato in locale; richiede la migrazione 006; manca: prova sull'iPhone) |
| 20 | Giorni passati, pasti su misura, piatti comuni nel catalogo | in prova (fatto e provato in locale; richiede la migrazione 007; manca: prova sull'iPhone) |
| 21 | Fino a 4 sport, giorni con più sport, voci trascinabili tra i pasti | in prova (fatto e provato in locale; richiede la migrazione 008; manca: prova sull'iPhone) |
| 22 | Calorie per sport (MET) sommate nel target | in prova (fatto e provato in locale; manca: prova sull'iPhone) |
| 23 | Pop-up dell'obiettivo acqua e campi numerici solo cifre | in prova (fatto e provato in locale; manca: prova sull'iPhone) |
| 24 | Sport da scegliere (correzione #18 della revisione) | fatto (migrazione 009 eseguita e PR unita il 19/10/2026; manca: prova sull'iPhone) |
| 25 | Test end-to-end nel repo e CI | fatto (PR unita il 19/10/2026, CI verde) |

Gli step 1-7 portano a un primo uso reale quotidiano. Gli step 8-10 e 13-23 sono fatti e in prova sull'iPhone, l'11 è in corso (vedi tabella); lo step 12 (OTP) non si fa più (ADR-064).

---

## Step 2 · Setup, PWA, deploy
Fare: progetto Vite + React + TypeScript nella radice; Tailwind con i token di `DESIGN.md`; Vitest; vite-plugin-pwa (manifest in italiano, icone 192/512/maskable, apple-touch-icon 180, `display: standalone`, `registerType: 'prompt'`); struttura cartelle di `ARCHITECTURE.md`; layout con barra di navigazione e schermate segnaposto; `.gitignore` e `.env.example`; deploy Vercel da GitHub.
Accettazione:
- Da iPhone: "Aggiungi alla schermata Home" crea l'icona, l'app si apre a schermo intero senza barra di Safari.
- La barra in basso rispetta la safe area e non copre contenuti.
- Manifest valido e service worker registrato (Chrome DevTools → Application, sul computer).
Non fare: nessuna logica, nessun database.

## Step 3 · Database e login
Fare: progetto Supabase; migrazione 001 con tutte le tabelle di `DATA_MODEL.md`, `grant` espliciti a `authenticated` (e nessuno ad `anon`), RLS e indici; login con **email e password** (ADR-028; l'OTP di ADR-014 è rinviato allo step 12); guardia di route (senza sessione → login); client in `data/supabase.ts`. La schermata dati personali è spostata allo step 6 (ADR-027).
Accettazione:
- Verifica RLS con due utenti completata (`SECURITY.md`) e annotata.
- Registrazioni aperte disattivate dopo la creazione dell'utente.
- Login con email e password funzionante **dentro la PWA installata** (non solo in Safari), con la password proposta dal Portachiavi iCloud; si resta collegati.
- Sessione: chiudere e riaprire l'app dopo qualche minuto, dopo un giorno e dopo una settimana; se chiede di nuovo il login, annotarlo in `DECISIONS.md`.
- Utente creato dal pannello con password lunga e "Auto Confirm User"; lunghezza minima della password alzata in Supabase.
- Nessuna chiave diversa dalla publishable nel repo.

## Step 4 · Cibi e ricette
Fare: elenco e ricerca dei propri cibi, creazione/modifica/eliminazione, preferiti; ricette con ingredienti, peso cotto e calcolo per 100 g (`lib/nutrition.ts` con test).
Accettazione:
- "Pasta al ragù" creata come ricetta da 3 ingredienti: i valori per 100 g tornano con il calcolo a mano.
- Validazione di `DOMAIN_RULES.md` §9 attiva (macro > 100 g rifiutati).
- Eliminare un ingrediente usato in una ricetta è bloccato con messaggio chiaro.

## Step 5 · Registro pasti
Fare: schermata Oggi con card pasto; aggiunta rapida (recenti, preferiti, ricerca, grammi con − / +); modifica ed eliminazione voce; totali del giorno; aggiornamento di `last_used_at`; snapshot di nome, kcal e macro.
Accettazione:
- Registrare un pasto richiede al massimo 3 tocchi per un cibo recente.
- Modificare i valori di un cibo NON cambia le voci già registrate.
- Cancellare un cibo lascia le voci con il loro nome.

## Step 6 · Target e macro
Fare: **schermata dati personali alla prima apertura** (sesso, data di nascita, altezza, peso obiettivo; crea la riga di `profiles`, senza profilo l'app porta lì; ADR-027); profilo con parametri; `lib/nutrition.ts` (BMR, mantenimento, target, macro) con tutti i test di `TESTING.md`; creazione di `daily_targets` alla prima apertura del giorno; anello e barre macro; selettore tipo di giorno.
Accettazione:
- Prima apertura senza profilo → schermata dati personali; dopo il salvataggio non ricompare.
- Limiti di validazione dei dati personali decisi con l'utente e scritti in `DOMAIN_RULES.md` prima di scrivere il codice.
- Con il profilo di esempio fittizio di `DOMAIN_RULES.md` il target è 3130 (riposo) e 3330 (calcio), macro 150/75/464 e 150/75/514.
- Cambiare un parametro nel profilo non modifica i giorni passati.
- Oltre il target l'anello mostra "oltre di N kcal".

## Step 7 · Peso
Fare: inserimento del peso mattutino (upsert per giorno), media mobile 7 giorni con minimo 4 pesate, grafico con punti e linea, distanza dal traguardo, pendenza.
Accettazione:
- Test di `weight.ts` passati.
- Una seconda pesata nello stesso giorno sostituisce la prima.
- Con meno di 4 pesate non appare la media, solo i punti.
- Il BMR usa la media mobile quando disponibile, altrimenti l'ultima pesata.

## Step 8 · Open Food Facts e barcode
Fare: ricerca testuale e per barcode via Open Food Facts; conversione e validazione della risposta in un tipo interno; salvataggio nei propri cibi alla prima scelta; scanner con `@zxing/browser`.
Prima di scrivere: leggere la documentazione attuale di Open Food Facts per endpoint, parametri, limiti di richieste e requisiti (ad esempio l'identificazione dell'app). Non assumere URL o campi a memoria.
Accettazione:
- Scansione di 5 prodotti reali diversi su iPhone, nella PWA installata, anche con poca luce (o con la torcia).
- Prodotto senza dati nutrizionali o con campi mancanti → proposta di creazione manuale, mai valori a zero silenziosi.
- Permesso fotocamera negato gestito.
- Un fixture di risposta (con dati inventati o pubblici del prodotto) testa la conversione.

## Step 9 · Statistiche
Fare: `lib/stats.ts` con test; schermata con selettore settimana/mese, numeri chiave, grafico calorie/target, peso, distribuzione pasti, cibi frequenti.
Accettazione:
- I giorni non registrati sono esclusi da medie e conteggi.
- Un periodo vuoto mostra lo stato vuoto.
- I numeri tornano con un calcolo a mano su una settimana di prova.

## Step 10 · Ricalibrazione
Fare: `lib/recalibration.ts` con tutti i test di `TESTING.md`; esecuzione settimanale lazy (alla prima apertura dopo la scadenza); scheda in Profilo con proposta, numeri e pulsanti accetta/rifiuta; scrittura su `tdee_estimates`.
Accettazione:
- Con meno di 21 giorni, 80% di registrazione o 10 pesate: messaggio "servono più dati", nessuna proposta.
- Pendenza tra +0,20 e +0,40 kg/sett.: nessuna proposta.
- Accettare aggiorna `activity_factor` e vale dal giorno dopo; rifiutare non cambia nulla.

## Step 11 · Rifinitura e uso reale
Fare: icona e schermata di avvio definitive, prestazioni, stati vuoti/errore/offline ovunque, accessibilità (contrasto, aree toccabili, label), 2 settimane di uso reale con elenco dei problemi.
Accettazione: lista di problemi incontrati dall'utente corretta o classificata come v2; `npm audit` senza vulnerabilità alte.

## Step 12 · Login con codice OTP — superato da ADR-064
Non si fa più: il login resta con email e password, definitivo (ADR-028, ADR-064). Un login con codice via email servirebbe solo se un giorno si comprasse un dominio per poter inviare email ai tester; in quel caso il codice del vecchio tentativo è nella storia di git (commit `3a69c12`) e le decisioni da riprendere sono in ADR-014 (codice invece del link magico, per la PWA installata su iOS).

## Step 13 · Peso più visibile e promemoria (richiesta dell'utente, 8/10/2026)
Le regole di calcolo del peso (§4) NON cambiano: pesarsi spesso resta il modo per avere media, pendenza e ricalibrazione.
Fare: voce "Peso" raggiungibile anche da Statistiche; promemoria in Oggi se non ti pesi da 5 giorni o più (o non c'è nessuna pesata); in Peso un riepilogo "ultimi 5 giorni" (pesate, media, variazione rispetto ai 5 giorni prima).
Accettazione:
- Con l'ultima pesata di 6 giorni fa compare il promemoria; dopo aver registrato il peso sparisce.
- Il riepilogo degli ultimi 5 giorni torna con un calcolo a mano.

## Step 14 · Porzioni casalinghe e liquidi in ml
Fare: ogni cibo ha un'unità (g o ml: per i liquidi i valori sono per 100 ml, come nelle etichette) e una lista di porzioni con nome e quantità ("1 uovo medio = 50 g", "1 cucchiaio = 10 g", "1 bicchiere = 200 ml"); nel pannello si sceglie la porzione e quante (es. 2 uova) e la quantità si calcola da sola, restando modificabile; snapshot della voce con l'unità; migrazione 003.
Accettazione:
- "2 uova medie" registra 100 g con i valori giusti.
- Un latte in ml registra 200 ml con i valori per 100 ml dell'etichetta.
- Le voci già registrate non cambiano se cambi le porzioni del cibo.

## Step 15 · Acqua
Fare: card Acqua in Oggi con un tocco per bicchiere (200 ml), bottiglietta (500 ml), bottiglia (1,5 L) e per i propri contenitori salvati (es. borraccia), più una quantità libera; obiettivo giornaliero impostato dall'utente nel Profilo (nessun valore predefinito); annulla l'ultima aggiunta; l'acqua non ha calorie e non entra nel diario dei pasti. Migrazione 003.
Accettazione:
- Tre tocchi diversi sommano correttamente nel giorno (giorno locale Europe/Rome).
- Un contenitore personalizzato resta salvato e compare tra i tasti rapidi.
- Senza obiettivo si vede solo il totale; con obiettivo "bevuti / obiettivo".

## Step 16 · Catalogo di ingredienti mediterranei
Fare: catalogo di alimenti semplici (niente piatti composti) con kcal e macro per 100 g e porzioni casalinghe, prodotto in un'altra chat con il testo di `docs/prompts/catalogo-ingredienti.md` e fonte per ogni voce (CREA come fonte principale); file JSON nel repo (dati pubblici, nessun dato personale), validato con zod e regole §9 da un test; scheda "Catalogo" in Aggiungi pasto; alla prima scelta la voce si salva tra i propri cibi.
Accettazione:
- Il test di validazione del catalogo passa su tutte le voci (nessuna con macro > 100 g o kcal incoerenti senza nota).
- Ogni voce ha la fonte.
- Scegliere una voce del catalogo la salva tra i propri cibi una sola volta.

## Step 17 · Richieste dell'utente dell'8/10/2026
Fare: promemoria del peso ogni giorno in cima a Oggi (pulsante a destra) finché non ti pesi; nuovo pasto "Snack" tra colazione e pranzo e il vecchio "Snack" rinominato "Spuntino" (migrazione 004); acqua con "− N +" per ogni contenitore e per le quantità libere; salvare un contenitore non aggiunge acqua; Cibi con "Preferiti" (stella, matita per modificare) e "Alimenti recenti" (al massimo 8), pulsanti Nuovo cibo / Nuova ricetta in alto, elenco completo con "Tutti i tuoi cibi"; catalogo a riquadri con icona per categoria e stella su ogni voce, i preferiti in cima alla categoria.
Accettazione:
- Senza pesata di oggi il promemoria è il primo elemento sotto l'intestazione; dopo la pesata sparisce.
- Una voce registrata nello Snack resta in "Snack"; le voci "snack" già registrate compaiono in "Spuntino".
- Due bicchieri → contatore 2; "−" ne toglie uno; 200 ml scritti a mano non contano come bicchiere.
- Salvare la borraccia lascia invariato il totale del giorno; il suo "+" aggiunge 750 ml.
- Stella su una voce del catalogo → in cima alla categoria e in "Preferiti" di Cibi.
- "Alimenti recenti" mostra al massimo 8 cibi, dal più recente.

---


## Step 18 · Tester invitati (richiesta dell'utente del 9/10/2026)
Fare: migrazione 005 (`allowed_emails`, hook "Before User Created", `delete_my_account`, indice mancante); schermata Registrati con consenso esplicito (dati sulla salute) salvato nei metadati; link "Registrati", "Password dimenticata?" e "Privacy" su Accedi; pagina pubblica `/privacy`; nel Profilo "Esporta i miei dati" ed "Elimina account" (scrivere ELIMINA); all'uscita pulizia di cache, localStorage e sessionStorage. Script RLS esteso e script curl senza sessione. Nessuna nuova funzione dell'app.
Accettazione:
- Email non invitata: rifiutata con "Registrazione solo su invito…"; email invitata (maiuscole diverse comprese): account creato e si arriva al Benvenuto.
- Senza consenso o con password sotto 8 caratteri non parte nessuna richiesta.
- Il nuovo utente non vede nessun dato degli altri; l'esportazione contiene solo i suoi dati, da tutte le tabelle.
- Dopo "Esci" nel browser non resta nessuna chiave con dati dell'utente.
- "Elimina account" cancella l'utente e tutte le sue righe e niente degli altri.
- `rls_two_users.sql` e `no_session.sh` passano sul progetto reale.
## Step 19 · Obiettivo, sport e tutorial (richiesta dell'utente del 9/10/2026)
Fare: migrazione 006 (`profiles.goal`, `cut_rate_pct`, `sports`, `tutorial_done_at`; tipi di giorno `rest`/`sport_1`/`sport_2`/`both`); obiettivo Mettere massa / Mantenere / Definizione (cut) con ritmo in % del peso a settimana (ADR-066); sport liberi (max 2) con "Palestra" consigliato, da cui nascono i tipi di giorno ("Palestra + calcio"); Benvenuto in 3 passi (Dati, Obiettivo, Allenamento con livello di attività); nel Profilo "Obiettivo e sport"; ricalibrazione con bande per obiettivo; tutorial a popup "1/8" sulle funzioni principali, riapribile da "Rivedi il tutorial".
Accettazione:
- Cut: target di riposo = mantenimento − (peso · ritmo% · 7700 / 7), arrotondato a 10 (75 kg, 0,5%: 2848 → 2440); senza un peso obiettivo sotto il peso attuale non si salva.
- Con Palestra e Calcio i tipi di giorno sono Riposo, Palestra, Calcio, Palestra + calcio; togliendo uno sport un giorno che lo usava torna a Riposo.
- Il profilo del titolare (migrato) resta identico: stessi target di prima.
- Il tutorial parte da solo al primo accesso, va da 1/8 a 8/8 cambiando schermata, "Salta"/"Fine" lo segnano come visto, "Rivedi il tutorial" lo riapre.
- Typecheck, lint, test, build e tutti gli e2e passano; axe senza violazioni.

## Step 20 · Giorni passati, pasti su misura, piatti comuni (richiesta dell'utente dell'11/10/2026)
Fare: in Oggi le frecce ‹ › accanto al titolo portano ai giorni passati (fino a 14 giorni indietro, `?data=`) per registrare ciò che si era dimenticato negli stessi pasti, con avviso "Stai modificando un giorno passato" e "Torna a oggi"; anche con lo swipe orizzontale sulla home (destra = giorno precedente, sinistra = giorno dopo) con animazione, ignorato se parte dal bordo sinistro o è soprattutto verticale (ADR-070); ingranaggio a destra di "Pasti" per creare, rinominare, riordinare (tenendo premuto un pasto e trascinandolo su o giù, con due linee chiare come maniglia, ADR-071) ed eliminare i propri pasti (migrazione 007, `meal_slots`; fino a 8, nome ≤ 20 caratteri); categoria "Piatti comuni" nel catalogo con 23 piatti calcolati dagli ingredienti CREA già presenti (ADR-072).
Accettazione:
- Da Oggi → ‹ → "Ieri" → + Aggiungi in Colazione → la voce è registrata con la data di ieri, in Colazione, e non compare in Oggi; un `?data=` troppo vecchio, futuro o sbagliato riporta a oggi.
- Ingranaggio: un pasto nuovo compare in Oggi, in Aggiungi e in Statistiche; rinominare mantiene le voci già registrate; un nome doppione (anche con maiuscole diverse) è rifiutato; un pasto con voci non si elimina (messaggio chiaro), uno vuoto sì; non si scende sotto 1 pasto.
- I pasti di chi esiste già restano Colazione, Snack, Pranzo, Cena, Spuntino con le voci di prima; chi crea il profilo li riceve dal database.
- Piatti comuni: 23 voci, ognuna con la ricetta nella fonte e la dicitura STIMA; scegliere un piatto lo salva tra i propri cibi, modificabile.
- `rls_two_users.sql` passa anche con `meal_slots` e `no_session.sh` la include.

## Step 21 · Sport fino a 4 e voci trascinabili (richiesta dell'utente del 12/10/2026)
Fare: migrazione 008 (sport del profilo da 2 a 4; tipo di giorno = insieme di sport, `sport_1+sport_3`, il vecchio `both` diventa `sport_1+sport_2`); nel selettore del giorno si toccano gli sport fatti quel giorno, anche più di uno, e le combinazioni ("Palestra + calcio + nuoto") nascono dai tocchi; in Oggi una voce si sposta in un altro pasto tenendola premuta e trascinandola (ADR-074).
Accettazione:
- Con 4 sport nel profilo: Palestra poi Nuoto in Oggi → "Giorno: Palestra + nuoto" (`sport_1+sport_3`); un secondo tocco su uno sport lo toglie; "Riposo" toglie tutto; il bonus resta uno solo (+200).
- Il database rifiuta il quinto sport e i tipi di giorno non validi; chi aveva `both` ora ha `sport_1+sport_2`; togliendo uno sport dal profilo, i giorni che lo usavano perdono solo quello (se non resta niente, Riposo).
- Tenendo premuta una voce in Colazione e rilasciandola su Pranzo (vuoto o con voci) la voce passa a Pranzo con grammi e calorie invariati; rilasciata fuori da un pasto o sul proprio torna al suo posto; un tocco veloce apre ancora la modifica; un movimento prima del tempo non sposta.
- Mentre si trascina una voce lo swipe tra i giorni è sospeso.

## Step 22 · Calorie per sport (richiesta dell'utente del 12/10/2026)
Fare: calorie di un allenamento medio per tennis, corsa, calcio e palestra dal Compendium of Physical Activities ((MET − 1) · peso · ore), sommate quando in un giorno ci sono più sport; il bonus di riserva del profilo vale per gli sport fuori tabella; in Oggi si vede "Bonus di oggi: +731 kcal (Palestra 281 + Calcio 450)" (ADR-075). Nessuna migrazione.
Accettazione:
- A 75 kg: Tennis 525, Corsa 495, Calcio 450, Palestra 281 kcal; il tipo di giorno somma gli sport scelti (Palestra + Calcio = 731 → target 3860 con il profilo di esempio).
- Uno sport fuori tabella (es. Nuoto) vale il bonus di riserva (200) e si somma agli altri.
- Il peso del giorno cambia le kcal (60 kg di Calcio = 360).

## Step 23 · Obiettivo acqua in un pop-up e campi numerici (richiesta dell'utente del 12/10/2026)
Fare: in Oggi → Acqua, "Imposta un obiettivo d'acqua" apre un pop-up per scriverlo lì (litri), invece di portare nel Profilo; con l'obiettivo c'è "Cambia obiettivo" (modifica o "Togli l'obiettivo"); tutti i campi che chiedono solo un numero mostrano la tastiera numerica e accettano solo cifre e una virgola (ADR-076).
Accettazione:
- Il pop-up si apre in Oggi, con il campo già attivo; "2 litri e mezzo" diventa "2", "2,5,7a" diventa "2,57"; 0 o un valore non valido mostra il messaggio nel pop-up; il salvataggio aggiorna "1,45 L di 2 L".
- Lo stesso vale per peso, altezza, calorie, macro, grammi, ml, quantità delle porzioni e peso della ricetta (virgola o punto), e per codici a barre e capienze (solo cifre); nomi, email e password restano liberi.

## Step 24 · Correzione #18 della revisione: sport assegnati per errore (19/10/2026)
Fare: migrazione 009 (`sports_choice_pending`, azzeramento di `["Palestra","Calcio"]`, target di oggi e futuri di quei profili cancellati), pannello "Scegli i tuoi sport" alla prima apertura e avviso in Oggi (ADR-077).
Accettazione:
- Dopo la 009 un profilo con `["Palestra","Calcio"]` ha zero sport e la richiesta in attesa; un profilo con altri sport non cambia; i target dei giorni passati restano.
- All'apertura il pannello si apre (non sopra il tutorial); "Più tardi" lo rimanda alla prossima apertura e lascia l'avviso in Oggi; nel frattempo oggi è riposo (3130 con il profilo di esempio).
- "Salva i miei sport" o "Non faccio sport" chiudono la richiesta e ricalcolano il target di oggi; su iPhone SE i pulsanti restano visibili.

## Step 25 · Test end-to-end nel repo e CI (revisione #1, 19/10/2026)
Fare: i 19 test end-to-end (step 4-24, revisione dell'8/10, senza rete, accessibilità) in `tests/e2e/` con `@playwright/test`; Supabase simulato (`tests/e2e/setup`); GitHub Actions con typecheck, lint, test, build ed end-to-end (ADR-078).
Accettazione:
- `npm run test:e2e` passa da zero seguendo `tests/e2e/README.md`; ogni test parte da un database pulito e non dipende dall'ordine.
- La CI gira su ogni PR senza segreti e senza toccare il progetto reale; se fallisce, il report è scaricabile.

## Step 42 · Gym V2, prompt 2: dati e motore allenamento (richiesta dell'utente del 4/12/2026, ADR-097)
Fare: migrazione 021 (stato, ultima attività, pause, legame con il piano, RIR/nota/dolore per serie); `lib/workoutStats.ts` (serie dirette, volume, e1RM, miglior serie, record, settimana del blocco); pause e durata in `lib/workoutSession.ts`.
Accettazione:
- La migrazione su dati vecchi non perde nulla: le sessioni diventano `active` o `completed` con ultima attività coerente.
- Le serie dirette di una settimana completata del piano coincidono con la tabella dei target (verificato sul file vero per S1-S5).
- Bozze e sessioni in corso non entrano in serie dirette, record e "Ultima volta".
- Test verdi su tutte le funzioni (e1RM, record, pause, intervallo date, secondari separati).

## Step 41 · Gym V2, prompt 1: modalità Palestra (richiesta dell'utente del 4/12/2026, ADR-096)
Fare: `GymLayout` senza barra inferiore, tema scuro scoped, animazione d'ingresso e d'uscita, Home Gym (Oggi dal piano, settimana, statistiche, segnaposto mappa), navigazione Home · Progressi · Scheda · Storico, mini-barra "Allenamento in corso". Seguono, ognuno con il tuo ok: 2 dati e motore, 3 allenamento attivo, 4 auto-chiusura, 5 mappa del corpo, 6 progressi, 7 rifinitura e QA.
Accettazione:
- Toccando Palestra la barra inferiore non c'è; la X della Home Gym riporta a Oggi anche con un allenamento attivo, che riappare nella mini-barra.
- Le schermate della palestra sono scure, il resto dell'app no; rosso e ambra non compaiono nella palestra.
- Con "riduci movimento" c'è solo una dissolvenza; il rientro entro 60 secondi usa l'animazione breve.
- axe: 0 violazioni sulla Home Gym; aree toccabili ≥ 44 px.

## Step 40 · Scheda del coach, parte C: allenarsi dalla scheda (richiesta dell'utente del 4/12/2026, ADR-095)
Fare: "Inizia allenamento" propone la scheda del coach con scelta di settimana e seduta; l'allenamento si precompila con esercizi, serie, ripetizioni e recupero di quella settimana e con RIR, tempo, superserie e note nella nota dell'esercizio; "Avvia questa seduta" in Panoramica e Sedute. Nessuna migrazione. Restano della parte C: foto del 10 gennaio (solo sul dispositivo) e promemoria della domenica.
Accettazione:
- Da Inizia allenamento si sceglie la scheda del coach, S3 e Lunedì: il primo esercizio è "Box jump" 4×3; in S6 il salto è 3×3 e le serie degli altri esercizi sono ridotte dalle regole dello scarico.
- Serie, ripetizioni e recupero dell'allenamento coincidono con la tab Sedute della stessa settimana; RIR, tempo e superserie si leggono nella nota di ogni esercizio.
- Gli esercizi senza corrispondenza nell'elenco si creano una volta sola; il secondo allenamento della stessa seduta mostra "Ultima volta" e propone i pesi.
- Il tasto "Avvia questa seduta" apre la schermata con scheda, settimana e seduta già scelte; con un allenamento già in corso propone di riprenderlo.

## Step 39 · Scheda del coach, parte B: check-in (richiesta dell'utente del 2/12/2026, ADR-094)
Fare: migrazione 020 (`coach_checkins`, `body_measurements`, `coach_video_checks`); tab Check-in con il modulo della settimana (peso medio dalle pesate di Peso, energia, sonno, dolore, performance, fatica, note, vita nelle settimane che la chiedono), "Condividi check-in" per WhatsApp, elenco dei check-in salvati, checklist dei video. Passaggi tuoi: reimportare il file della scheda aggiornato (ha le settimane della vita e i video come compiti); la 020 la applico io solo se me lo dici.
Accettazione:
- In S1 il peso medio è già scritto, preso dalle pesate della settimana, e si può cambiare.
- Salvi il check-in, esci e rientri: i valori ci sono; salvandolo di nuovo non nasce un secondo check-in.
- In S2, S4 e S6 compare la vita; dopo il salvataggio la misura è nello storico.
- "Condividi check-in" apre il foglio di condivisione con il testo (solo i campi compilati).
- Le spunte dei video restano dopo aver chiuso l'app.

## Step 38 · Scheda del coach, parte A (richiesta dell'utente del 2/12/2026, ADR-093)
Fare: migrazione 019 (`coach_programs`); Palestra → Scheda del coach: import del file JSON, tab Panoramica (obiettivi, settimana di oggi, avanzamento, prossimo allenamento), Settimane (S1-S6), Sedute (esercizi apribili, superserie raggruppate, valori della settimana scelta), Guida, Check-in (solo testi); ricerca; copia per l'uso senza rete. Passaggi tuoi: importare il file della scheda dall'iPhone (la 019 l'ho applicata io il 4/12/2026; resta facoltativo `rls_two_users.sql` sul progetto reale). Poi: parte B (check-in, vita, WhatsApp, video) e parte C (foto sul dispositivo, promemoria della domenica, "Avvia questa seduta").
Accettazione:
- Le serie settimanali calcolate dalle sedute coincidono con la tabella della scheda; lo stesso per il volume di ogni seduta.
- In S3 il primo esercizio del lunedì è Box jump 4×3; in S6 è il salto con contromovimento 3×3 e gli altri esercizi hanno le serie dello scarico.
- Cercando una parola delle note si arriva all'esercizio aperto.
- Senza rete, dopo averla aperta una volta, la scheda si vede lo stesso.

## Ritocco alla Fase 4 · Ripetizioni per serie e filtri (richiesta dell'utente del 21/10/2026, ADR-092)
Fare: migrazione 018; nelle schede una riga per serie (ripetizioni a sinistra, chili a destra) con "+ Aggiungi serie"; filtro per attrezzo nel selettore degli esercizi; la libreria ricorda ricerca e filtri tornando indietro. Passaggi tuoi: nessuno (la 018 la applico io).
Accettazione:
- Un esercizio nuovo ha 3 righe da 10 ripetizioni; "+ Aggiungi serie" crea una riga uguale all'ultima; "×" toglie proprio quella riga con le sue ripetizioni e il suo peso.
- Nel selettore, scegliendo un attrezzo restano solo gli esercizi di quell'attrezzo, divisi per gruppo.
- In Esercizi: filtro gruppo + attrezzo, apri un esercizio, torna indietro: i filtri sono rimasti.
- Avviando un allenamento le ripetizioni previste di ogni serie sono quelle della scheda.
## Step 37 · Sessione di allenamento (Fase 5a, ADR-091)
Fare: migrazione 017 (sessioni, esercizi, serie, `last_sets`); Palestra → Inizia/Riprendi allenamento, Allenamenti (storico); serie con kg, ripetizioni, tipo e spunta; stato esercizio; cronometri; "ultima volta"; schermo acceso; riepilogo. Passaggi tuoi: nessuno (la 017 la applico io). Resta alla 5b: salvataggio offline.
Accettazione:
- Avvii da una scheda (giorno suggerito) o in modo libero; peso e ripetizioni sono precompilati dall'ultima volta.
- Spunti le serie, aggiungi/togli serie, salti o aggiungi esercizi; ricaricando la pagina tutto resta.
- Termina riassume i saltati; lo storico non cambia se poi rinomini l'esercizio.
- Con una sessione aperta non se ne avvia un'altra.
## Step 47 · Rifinitura, prestazioni e QA (Gym V2, prompt 7, ADR-102)
- [x] Impostazioni palestra: chiusura automatica, +N s del recupero, suono, vibrazione, animazioni, schermo acceso, gradino del carico per attrezzo.
- [x] Stati di caricamento ed errore in Home Palestra e Progressi; una richiesta sola per allenamento aperto + chiusura automatica.
- [x] Accessibilità: chip delle serie a 44 px, nomi per VoiceOver col testo visibile; axe esteso alle schermate Gym V2.
- [x] e2e `step47-gym-v2` (flusso completo, chiusura automatica, migrazione da dati vecchi); step 34, 36, 37 aggiornati alla modalità Palestra.
- [x] Documento finale `docs/GYM_V2.md` con checklist QA.
- [x] Unità: solo kg (deciso 07/12/2026).
- [ ] Testo dinamico secondo le regole iOS (Dynamic Type): deciso, da fare in uno step successivo.
- [ ] Da provare sull'iPhone: le voci "manuale" della checklist in `docs/GYM_V2.md`.

## Step 46 · Sezione Progressi (Gym V2, prompt 6, ADR-101)
- [x] Panoramica del blocco: settimana, aderenza, "Sposta il blocco", doppia progressione, serie contro target, durata, test di fine blocco.
- [x] Esercizi con grafici (carico, rip., e1RM, volume), record, ultima volta, stato; segnali dal piano e "Scrivi al coach".
- [x] Bilanciamento spinta/tirata, giorni dall'ultimo allenamento, report settimanale, CSV.
- [ ] Da decidere: soglia di "fatica alta" (da scrivere nella scheda), destra/sinistra e correlazioni (non fatti).
- [ ] Da provare sull'iPhone: condivisione del CSV e del report, "Sposta il blocco" sui dati veri.

## Step 45 · Mappa del corpo (Gym V2, prompt 5, ADR-100)
- [x] SVG fronte/retro con 15 regioni; giallo tratteggiato 1–69 %, rosso ≥ 70 %, rosso intenso > 100 % del target della scheda.
- [x] Filtro periodo, pannello al tocco (serie/target, ultimi esercizi, ultimo allenamento, andamento), indicatore Salti, mini mappa in Home e nel riepilogo.
- [x] Solo allenamenti confermati; elenco testuale per l'accessibilità.
- [ ] Da provare sull'iPhone: fluidità dell'animazione, scorrimento fronte/retro, tocco sulle regioni piccole.

## Step 44 · Chiusura automatica dell'allenamento dimenticato (Gym V2, prompt 4, ADR-099)
- [x] 3 ore di inattività → bozza con fine all'ultima attività; controllo all'avvio, al ritorno nell'app e all'apertura di Gym Mode; idempotente.
- [x] Banner Conferma / Elimina in Home Palestra; bozze escluse da statistiche, "ultima volta" e conteggio settimanale.
- [ ] Da provare sull'iPhone: allenamento lasciato aperto > 3 ore (o `last_activity_at` ritoccata a mano sul DB di prova).

## Step 43 · Allenamento attivo (Gym V2, prompt 3, ADR-098)
- [x] Domanda "partita" all'avvio e regole `matchRules` dalla scheda; avvio → riscaldamento spuntabile → serie → riepilogo.
- [x] Serie con un tocco (valori dall'ultima volta, stepper per attrezzo, RIR reale 0-4, dolore, nota), annulla ultima serie.
- [x] Recupero da orari, +30 s, bip a fine; superserie alternate con serie diverse; guida del tempo.
- [x] Doppia progressione, record con badge, sostituzione attrezzo, riordino, pausa/riprendi, aggiungi esercizio, riepilogo (durata, volume, serie per muscolo, record).
- [ ] Da provare sull'iPhone: timer con app in secondo piano 5 min, kill dell'app a metà serie.

## Step 36 · Schede di allenamento (Fase 4, ADR-090)
Fare: migrazione 016; Palestra → Schede: crea (nome, giorni, giorno della settimana facoltativo), esercizi per giorno scelti per gruppo muscolare, serie con − e +, ripetizioni e peso per serie (dal ritocco ADR-092), recupero, nota, riordino, duplica giorno e scheda, archivia, elimina. Passaggi tuoi: nessuno (la 016 la applico io). Non c'è nessun tempo di recupero di partenza: serve una fonte (Fase 7).
Accettazione:
- Crei una scheda con 3 giorni e in ognuno aggiungi esercizi dal selettore (gruppi apribili); cercando "pulldown" lo trovi.
- Serie, ripetizioni (anche 8-12), pesi per serie, recupero e nota si salvano; togliendo una serie sparisce il suo peso.
- Duplica giorno e scheda copiano tutto; archivia toglie la scheda dall'elenco (si rivede con "Mostra anche le archiviate").
- Un esercizio usato in una scheda non si elimina: l'app dice di nasconderlo.
## Step 35 · Libreria esercizi (Fase 3, ADR-089)
Fare: migrazioni 013 (catalogo globale + esercizi personali) e 014 (718 esercizi); schermate Palestra → Esercizi (ricerca, filtri per gruppo e attrezzo, scheda con note, modifica, nascondi, ripristina, crea ed elimina i tuoi); script di importazione, glossario e report.
Passaggi tuoi: (fatto: i 5 casi di `docs/REPORT_ESERCIZI_CONTROLLO.md` sono decisi, migrazione 015); rivedere i nomi segnati "Nome da rivedere" quando ti capitano.
Accettazione:
- Palestra → Esercizi mostra 718 esercizi; cercando "pulldown" o "panca" compaiono quelli giusti; il filtro per gruppo e attrezzo restringe l'elenco.
- Scrivere una nota o cambiare un nome non cambia il catalogo degli altri; "Ripristina i valori originali" riporta il nome.
- Un esercizio nascosto sparisce dall'elenco e ricompare con "Mostra anche i nascosti".
- Un esercizio creato da te si può cercare, modificare ed eliminare; un altro utente non lo vede.
## Step 34 · Barra di navigazione e sezione Palestra (ADR-088)
Fare: barra Palestra / Cibi / Oggi (centro, rialzata) / Statistiche / Profilo; voce attiva verde; animazione di passaggio; schermata Palestra (vuota, la riempie la Fase 3).
Accettazione:
- La voce in cui sei è verde e le altre grigie, anche in Aggiungi pasto (Oggi) e dopo aver aperto il Peso.
- Passando da una sezione all'altra il colore e la schermata cambiano con un'animazione fluida; con "riduci movimento" attivo no.
- Si registra un cibo da Oggi in 3 tocchi ("+ Aggiungi" del pasto, cibo, Aggiungi).
## Step 33 · Promemoria dei pasti (Fase 2, ADR-087)
Fare: migrazione 012; Edge Function `send-reminders` e cron ogni 5 minuti; impostazioni nel Profilo (per ogni pasto: attivo, orario, orario diverso nel weekend); proposta di sospendere dopo 5 giorni; pasto registrato = niente promemoria.
Passaggi tuoi: eseguire la 012 e `supabase/setup/reminders_cron.sql` (con l'indirizzo del progetto) nel SQL Editor; pubblicare la funzione; eseguire `rls_two_users.sql`.
Accettazione:
- Sull'iPhone con le notifiche attive, un pasto con orario tra pochi minuti fa arrivare "È ora di registrare il pasto."; toccarla apre l'app.
- Se il pasto è già registrato prima dell'orario, la notifica non arriva.
- Con un orario diverso nel weekend, sabato e domenica arriva a quell'ora.
- Con il promemoria acceso e il pasto non registrato per 5 giorni di fila compare la proposta di sospendere; "Continua" la nasconde per altri 5 giorni.
- Nessuna notifica ripetuta nello stesso giorno per lo stesso pasto.
## Step 32 · Notifiche: push di prova (Fase 1, ADR-086)
Fare: tabella `push_subscriptions` (migrazione 011); sezione Notifiche nel Profilo (attiva, prova, disattiva); gestori push nel service worker; Edge Function `send-test-push` senza `service_role`. Nessun promemoria automatico (Fase 2, solo dopo il tuo OK).
Accettazione:
- Sull'iPhone con l'app dalla schermata Home, "Attiva le notifiche" chiede il permesso e "Invia notifica di prova" fa arrivare una notifica; toccarla apre l'app.
- Dal browser (non installata) la sezione spiega che serve installare l'app; con permesso negato indica dove cambiarlo.
- "Esci" toglie solo la subscription di quel dispositivo; un altro utente non vede né riceve nulla dei dispositivi altrui (controllo RLS a due utenti).
- Dopo un aggiornamento che cambia solo `push-handler.js` compare "Nuova versione disponibile".
## Step 31 · Prestazioni (revisione #15, #16, #17, #31, #33-#36; PR i, 19/10/2026)
Fare: meno richieste uguali e dati che restano freschi (ADR-085). Non fatti: #29, #30, #32.
Accettazione:
- Aprire Oggi: il profilo si scarica una volta, le pesate al massimo 3 volte, in tutto al massimo 16 richieste (prima 20).
- Tornare nell'app subito dopo non riscarica profilo, pasti, contenitori e cibi.
- Toccare un tipo di giorno non riscarica profilo e pesate; una nuova pesata non riesegue la ricalibrazione.
- Spostare una voce in un altro pasto è immediato; se il salvataggio di un profilo fallisce a metà la schermata mostra comunque il dato salvato.
## Step 30 · Accessibilità e PWA (revisione #8, #9, #45, #46, #48, #49, #51-#53; PR h, 19/10/2026)
Fare: pannelli con focus e altezza massima, anelli di focus, avvisi che aspettano, etichette, zone sicure, manifest, login (ADR-084). Restano da decidere #47 e le schermate di avvio.
Accettazione:
- Con la tastiera o VoiceOver un pannello porta il focus al titolo, lo trattiene, lo restituisce alla chiusura; la pagina sotto non scorre.
- Su uno schermo basso il pannello sta dentro lo schermo e la X si raggiunge.
- Controllo axe: 0 violazioni; aree ≥ 44 px.
## Step 29 · Sicurezza e privacy (revisione #19, #20, #21, #28; PR f, 19/10/2026)
Fare: header anti-clickjacking, pagina Privacy legata alle tabelle, migrazione 010 (ADR-082). Passaggio tuo: eseguire la 010 e i controlli RLS sul progetto reale.
Accettazione:
- `vercel.json` ha `X-Frame-Options: DENY` e `frame-ancestors 'none'` (un test lo verifica).
- La pagina Privacy nomina obiettivo, ritmo del cut, sport, nomi dei pasti, contenitori e tipo di giorno; aggiungere una tabella all'esportazione senza descriverla non compila.
- `rls_two_users.sql` passa sul progetto reale dopo la 010, e `no_session.sh` risponde "Nessun dato senza sessione".
## Step 28 · Correzioni ai calcoli (revisione #11, #12, #22, #27, #37-#43; PR e, 19/10/2026)
Fare: le correzioni di ADR-081 (arrotondamenti, null al posto di Infinity, avviso carboidrati solo in massa, riga settimanale della ricalibrazione, costanti in un solo file) con i test mancanti.
Accettazione:
- La proposta di ricalibrazione non supera mai il ±5% del mantenimento attuale.
- Se lunedì mancavano i dati e poi arriva una proposta, la scheda del Profilo la mostra (una sola riga a settimana).
- In definizione l'avviso "carboidrati sotto 3 g/kg" non compare.
- Restano da decidere #13 e #14 (vedi Punti aperti di DECISIONS).
## Step 27 · Riordino dei pasti senza trascinare (revisione #10; PR d, 19/10/2026)
Fare: pulsanti "Sposta su" e "Sposta giù" per ogni pasto, con annuncio a voce (ADR-080).
Accettazione:
- Con la tastiera o con VoiceOver si riordinano i pasti senza trascinare; il focus resta sul pulsante e la nuova posizione viene annunciata.
- Ai bordi (primo e ultimo pasto) il pulsante è disattivato.
## Step 26 · Sessione e rete (revisione #2-#5, #7, #50, #54; PR c, 19/10/2026)
Fare: id deciso dall'app e inserimento idempotente per voci pasto, acqua e contenitori; banner "Salvataggio in attesa"; il profilo non toglie l'app se il ricaricamento fallisce; pagina d'errore italiana su tutte le rotte; token scaduto gestito; controllo aggiornamenti al ritorno nell'app (ADR-079).
Accettazione:
- Se la risposta di un salvataggio si perde e si preme "Riprova", la voce è una sola.
- Senza rete il salvataggio aspetta, il banner lo dice e, tornata la rete, parte da solo una volta sola.
- Una schermata che non si carica mostra un messaggio in italiano con "Riprova"; un ricaricamento del profilo fallito in background non toglie l'app.
- `rls_two_users.sql` passa, anche con il caso dell'id di una voce altrui.

## Fuori scope in v1 (v2+)
Foto del piatto con stima IA, stima IA per piatti composti, promemoria automatici (Fase 2), esportazione CSV e backup, target per giorno della settimana, misure corporee e foto progresso, modalità offline vera.
