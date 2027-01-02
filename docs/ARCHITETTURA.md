# Architettura

## Perché questo stack

| Scelta | Alternative valutate | Motivo |
| --- | --- | --- |
| React Native con Expo | Flutter, Swift + Kotlin | Una base di codice con componenti di sistema veri: barra Liquid Glass su iOS, Material 3 su Android. Due app separate raddoppierebbero il lavoro; Flutter ridisegna i controlli |
| Supabase | Firebase, server proprio | Voti, posti e statistiche sono relazioni fra tabelle: servono transazioni e SQL. Il progetto si può esportare e ospitare altrove |
| Regole in Postgres | Funzioni serverless | Una sola transazione, nessun passaggio aggirabile dal telefono, niente altro da mantenere |
| Push dal database ad Apple e Google, con la funzione `push` | Expo, OneSignal | Nessun account in più e nessuno in mezzo: `pg_cron` e `pg_net` chiamano la funzione entro circa 30 secondi |

## Come viaggiano i dati

L'app legge le tabelle attraverso i permessi di riga e **scrive solo tramite funzioni** del database. Quando qualcosa cambia, il database manda sul canale privato della lega un semplice avviso e gli altri telefoni rileggono. Il canale non trasporta dati, solo che cosa è cambiato: per una risposta, una scheda o una quota si rileggono solo quelle, per il resto tutta la lega.

L'ultima versione letta resta sul telefono, quindi l'app si apre anche senza rete.

- **Risposte e pagelle** date offline restano in coda e partono da sole.
- **Risultato e voti in corso** si salvano come bozza e sopravvivono alla chiusura dell'app.
- **Tutto il resto** richiede la rete e lo dice.

## Niente doppioni, niente sovrascritture

- Ogni partita ha una versione. Se due organizzatori la modificano insieme, chi ha il modulo aperto vede aggiornarsi i campi che non ha toccato e tiene i suoi; se salva prima di aver ricevuto la novità viene fermato e deve riprovare.
- La bozza di un risultato scade solo se qualcun altro registra o corregge il risultato, non se cambia la quota o l'orario.
- Creazione partita, risultato e scheda di voto hanno un identificativo: ripetere l'invio dopo una rete caduta non crea copie.
- Le conferme bloccano la riga della partita, quindi non si superano i posti. La lista d'attesa segue l'ordine di conferma. Chi perde il posto esce anche dalla squadra, chi lo guadagna viene avvisato, e negli ultimi due giorni lo sa anche chi organizza.

## Dati

`profiles` persona, `leagues` lega, `league_members` appartenenza (anche ospiti): lo storico punta qui, così sopravvive all'account.
`seasons`, `match_series`, `matches`, `match_participants` (risposta, squadra, ruolo di quella partita), `goals`.
`ballots` chi ha votato, `votes` i voti, `match_ratings` medie, MVP e Overall dopo la partita, `season_awards`, `audit_log`.
`notifications`, `notification_prefs`, `push_tokens`, `guest_claims`.
`client_errors` errori imprevisti dell'app: messaggio, punto del codice e versione, legati all'account. Si leggono solo dal pannello di Supabase e spariscono dopo 30 giorni. Nessun servizio esterno.

Statistiche, medie e Overall si ricalcolano da capo a ogni correzione: non esistono contatori che possano sfasarsi.

La quota sta sulla partita in centesimi (`fee_cents`), il pagamento sul partecipante (`paid_at`). I conti in sospeso si sommano al momento, solo sulle partite giocate. L'app non muove denaro: tiene il conto.

## Regole di voto applicate dal database

Solo chi ha giocato vota, tutti tranne se stesso, una scheda completa, da 4 a 10 con mezzi punti. Finché la votazione è aperta si può rimandare la scheda: sostituisce quella di prima (`submit_ballot` con `p_replace`). Si pubblica quando hanno votato tutti o alla scadenza (48 ore, regolabile). Votare è facoltativo: con `skip_vote` si passa, e chi passa conta come chi ha finito (ci può ripensare finché è aperta). La lega può scegliere un'ora a cui escono le pagelle (`leagues.reveal_hour`): allora, se c'è almeno una scheda, si aspetta quell'ora. La chiusura a mano è possibile dopo un minimo di ore. Sotto i 3 voti ricevuti si resta «senza voto». A parità di media gli MVP sono più d'uno.

Se una correzione toglie dal campo un giocatore, i voti che ha **ricevuto** smettono di contare e tornano se lo si rimette. Quelli che ha **dato** restano: cancellarli farebbe muovere le medie degli altri e si capirebbe che cosa aveva scritto. Chi viene aggiunto a pagelle già uscite resta «senza voto» finché non si riapre la votazione.

**Chi legge i voti.** La tabella dei voti non è leggibile da nessuno: si passa da `get_match_votes`, che risponde solo a pagelle uscite. In Gestione lega si sceglie fra due regole:

- **Riservati** (all'inizio): i giocatori vedono le medie, solo gli admin vedono chi ha dato quale voto. Il vice no.
- **Palesi**: a pagelle uscite lo vede tutta la lega.

A votazione aperta non lo vede nessuno, nemmeno gli admin: di solito votano anche loro. La regola si fissa quando si apre la votazione, è scritta accanto al pulsante che invia i voti, e ogni cambio resta nel registro. Ogni scheda ricorda che cosa è stato promesso a chi l'ha inviata (`ballots.visibility`): nelle partite di una lega normale le legge sempre almeno chi è admin, anche se arrivano da una versione vecchia dell'app. Restano segrete le schede inviate quando la partita prometteva il segreto.

Limiti onesti: chi possiede il progetto Supabase può vedere i voti dal pannello; se una votazione viene riaperta e arriva una sola scheda nuova, confrontando le medie prima e dopo si può intuire quel voto; se in una partita resta segreta una sola scheda, un admin può ricavarla per differenza dalla media.

## Fra di noi, amici di passaggio, date ai voti

- **Contro altri o fra di noi** (`matches.internal`). Di solito la squadra A è «la nostra» e B il nome degli avversari. Fra di noi le due squadre sono «Chiari» e «Scuri», `max_players` conta tutti, ogni squadra ha il suo modulo (`formation`, `formation_b`). Il bilancio contro gli avversari si calcola sul telefono dai risultati, unendo lo stesso nome scritto in modi diversi.
- **Porto un amico** (`bring_friend`). Chiunque della lega aggiunge un ospite a una partita: occupa un posto come una conferma, resta scritto chi l'ha portato e solo quella persona o chi organizza lo toglie.
- **Data ai voti** (`matches.date_options`). La partita esiste senza data certa: ognuno segna quando può, chi organizza sceglie e da lì partono convocazione e promemoria. Finché il sondaggio è aperto la partita non è mai «iniziata»; se le date passano tutte, chi organizza viene avvisato e sceglie quella in cui si è giocato o ne propone altre.
- **Racconto, rivalità, affidabilità.** `get_league_games` restituisce le partite giocate con squadre, gol e assist: il racconto della partita e la «bestia nera» si calcolano sul telefono (`src/domain/story.ts`), senza bisogno di voti. `get_reliability` (assenze e ritiri dell'ultimo giorno) risponde solo a chi organizza.
- **Link della convocazione**: `/join/CODICE?m=PARTITA` apre quella partita a chi è già nella lega, e porta prima a iscriversi chi non lo è.

## Ospiti che si iscrivono

Con il codice personale l'ospite diventa titolare del proprio profilo. Se si era già iscritto per conto suo, chi amministra unisce i due dalla scheda dell'ospite: presenze, gol, voti e premi passano all'iscritto. Non si può fare se i due risultano in campo nella stessa partita.

## Sicurezza

- Row Level Security su tutte le tabelle: si vede solo ciò che appartiene alle proprie leghe.
- Quattro ruoli, assegnati dagli admin: giocatore; organizzatore (partite, squadre, risultati); vice admin (in più giocatori, inviti, stagioni, votazioni); admin (in più ruoli, regole, lettura dei voti, eliminazione della lega). Un vice non può rimuovere un admin né un altro vice. Una lega non resta mai senza admin.
- Nell'app c'è solo la chiave pubblica. La sessione sta nel portachiavi del telefono.
- Le foto sono in un archivio privato, visibili ai compagni tramite indirizzi temporanei.
- Eliminando l'account spariscono profilo, foto, accesso e dispositivi. Le partite restano agli altri con il nome «Ex giocatore».
