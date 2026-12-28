# Architettura

## Perché questo stack

| Scelta | Alternative valutate | Motivo |
| --- | --- | --- |
| React Native con Expo | Flutter, Swift + Kotlin | Una base di codice con componenti di sistema veri: barra Liquid Glass su iOS, Material 3 su Android. Due app separate raddoppierebbero il lavoro; Flutter ridisegna i controlli |
| Supabase | Firebase, server proprio | Voti, posti e statistiche sono relazioni fra tabelle: servono transazioni e SQL. Il progetto si può esportare e ospitare altrove |
| Regole in Postgres | Funzioni serverless | Una sola transazione, nessun passaggio aggirabile dal telefono, niente altro da mantenere |
| Push con Expo, spedite dal database | OneSignal, FCM/APNs diretti | Nessun servizio in più: `pg_cron` e `pg_net` le spediscono entro circa 30 secondi |

## Come viaggiano i dati

L'app legge le tabelle attraverso i permessi di riga e **scrive solo tramite funzioni** del database. Quando qualcosa cambia, il database manda sul canale privato della lega un semplice avviso e gli altri telefoni rileggono. Il canale non trasporta dati.

L'ultima versione letta resta sul telefono, quindi l'app si apre anche senza rete.

- **Risposte e pagelle** date offline restano in coda e partono da sole.
- **Risultato e voti in corso** si salvano come bozza e sopravvivono alla chiusura dell'app.
- **Tutto il resto** richiede la rete e lo dice.

## Niente doppioni, niente sovrascritture

- Ogni partita ha una versione. Se due organizzatori la modificano insieme, il secondo viene avvisato e deve rileggere.
- Creazione partita, risultato e scheda di voto hanno un identificativo: ripetere l'invio dopo una rete caduta non crea copie.
- Le conferme bloccano la riga della partita, quindi non si superano i posti. La lista d'attesa segue l'ordine di conferma.

## Dati

`profiles` persona, `leagues` lega, `league_members` appartenenza (anche ospiti): lo storico punta qui, così sopravvive all'account.
`seasons`, `match_series`, `matches`, `match_participants` (risposta, squadra, ruolo di quella partita), `goals`.
`ballots` chi ha votato, `votes` i voti, `match_ratings` medie, MVP e Overall dopo la partita, `season_awards`, `audit_log`.
`notifications`, `notification_prefs`, `push_tokens`, `guest_claims`.

Statistiche, medie e Overall si ricalcolano da capo a ogni correzione: non esistono contatori che possano sfasarsi.

La quota sta sulla partita in centesimi (`fee_cents`), il pagamento sul partecipante (`paid_at`). I conti in sospeso si sommano al momento, solo sulle partite giocate. L'app non muove denaro: tiene il conto.

## Regole di voto applicate dal database

Solo chi ha giocato vota, tutti tranne se stesso, una scheda completa, da 4 a 10 con mezzi punti. Si pubblica quando hanno votato tutti o alla scadenza (48 ore, regolabile). La chiusura a mano è possibile dopo un minimo di ore. Sotto i 3 voti ricevuti si resta «senza voto». A parità di media gli MVP sono più d'uno.

**Anonimato.** Nessuno può leggere la tabella dei voti, neppure chi amministra la lega dall'app. Si vede chi ha votato, non cosa. Due limiti onesti: chi possiede il progetto Supabase può vedere i voti dal pannello; se una votazione viene riaperta e arriva una sola scheda nuova, confrontando le medie prima e dopo si può intuire quel voto.

## Sicurezza

- Row Level Security su tutte le tabelle: si vede solo ciò che appartiene alle proprie leghe.
- Tre ruoli: giocatore, organizzatore (partite, squadre, risultati), amministratore (membri, stagioni, votazioni). Una lega non resta mai senza amministratore.
- Nell'app c'è solo la chiave pubblica. La sessione sta nel portachiavi del telefono.
- Le foto sono in un archivio privato, visibili ai compagni tramite indirizzi temporanei.
- Eliminando l'account spariscono profilo, foto, accesso e dispositivi. Le partite restano agli altri con il nome «Ex giocatore».
