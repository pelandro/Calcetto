# Verifiche fatte e limiti

## Superate

| Verifica | Esito |
| --- | --- |
| Regole e permessi sul database vero (`npm run test:db`) | 106 su 106 |
| Calcoli dell'app, scelta delle prove e via libera alla pubblicazione (`npm test`) | 76 su 76 |
| Giro completo con l'interfaccia (`npm run test:e2e`) | 37 passaggi su 37 |
| TypeScript, lint, `expo-doctor` | Nessun errore, 20 controlli su 20 |
| Pacchetti JavaScript iOS e Android | Generati |
| Compilazione nativa Android | Riuscita: APK arm64 di 39 MB, non ancora avviato su un telefono |
| Database online | Migrazioni applicate, registrazione con codice attiva, tabelle chiuse agli estranei |
| Cambio email con i due codici, come online | Il primo codice da solo non cambia niente, con il secondo l'indirizzo cambia |
| Contrasto dei testi, chiaro e scuro | Almeno 4,5:1 |
| Apertura senza rete con l'accesso scaduto (versione web) | Meno di un secondo, con gli ultimi dati salvati; la risposta data senza campo parte entro un minuto dal ritorno della rete |
| Database con 300 partite e 36.000 voti | Lettura più lenta 65 ms, ricalcolo completo degli Overall 0,3 secondi |
| Copia di sicurezza cifrata, online | Riuscita: tabelle principali presenti, file riaperto e identico |
| Ripristino, fra due database locali | Ogni tabella identica, accesso e scrittura funzionanti; anche con una copia di una versione precedente. Con password sbagliata, file rovinato, dati sbagliati o permessi mancanti non cambia niente |

**Il giro completo** usa due browser separati contro un Supabase locale: iscrizione, profilo, lega, invito aperto senza account, convocazione che compare all'altro senza ricaricare, risposta offline, ospite, formazione con cambio di modulo e scambio di posizioni, risultato con autogol, bozza dopo la chiusura e dopo una modifica della partita, confermato rimasto fuori dalla formazione, due modifiche insieme, ospite unito a un iscritto, ospite mai sceso in campo eliminato, pagelle aperte dalla Home, promemoria nel gruppo con i nomi di chi manca, voto offline, pubblicazione automatica, carta, voti letti da un admin e nascosti agli altri, nomina di un vice, voti palesi, due correzioni insieme, quote e conti, risultato da mandare nel gruppo, immagine da condividere, cambio stagione, partita contro altri con durata scritta a mano poi corretta ed eliminata, due leghe, password dimenticata, voto corretto a votazione aperta, data ai voti, amico portato alla partita, partita fra di noi con il risultato, link di una convocazione, schede del profilo e impostazioni, cambio di password ed email, eliminazione dell'account.

**I test sul database** coprono anche dieci conferme nello stesso istante, lista d'attesa, partite ricorrenti con cambio dell'ora, votazione scaduta con schede mancanti, giocatore che lascia la lega a votazione aperta, correzioni dopo la pubblicazione, cambio di ruolo, limiti del vice, chi può leggere i voti e quando, posizioni in campo e forfait, avversari senza giocatori, partite corrette o eliminate con gli Overall ricalcolati, ultimo amministratore, permessi fra leghe, sulle quote e sulle foto, promemoria senza doppioni e mai di notte, numero di pagelle da fare sull'icona, ospiti eliminati solo se non hanno mai giocato. `friends-rivals.test.ts` copre le partite fra di noi, il sondaggio sulla data, gli amici portati, i voti rimandati, chi riceve la data di nascita e le chiamate fatte come le fa la versione precedente dell'app. `reliability.test.ts` contiene un test per ogni problema trovato nella revisione di dicembre 2026: posti e squadre dopo un forfait, avvisi, voti dopo una correzione, unione degli ospiti, stagioni con risultati mancanti, date impossibili. `stats.test.ts` copre anche l'Overall ereditato fra stagioni. `revisione.test.ts` copre il sondaggio scaduto, la serie spostata di una settimana, il registro dopo un'eliminazione, chi può rientrare, il voto saltato, l'ora delle pagelle, l'affidabilità e le partite per il racconto. Il giro completo comprende una partita in cui nessuno vota, un sondaggio scaduto e l'apertura di ogni schermata in chiaro e in scuro.

## Quando girano

Su ogni pull request `scripts/cosa-provare.mjs` guarda i file cambiati e fa partire solo le prove che li riguardano:

| Cambia | Parte |
| --- | --- |
| Documenti, sito degli inviti, flussi di pubblicazione | Niente |
| `supabase/` | Database e giro completo |
| Schermate e logica dell'app | Codice e calcoli, giro completo |
| Avvio, accesso e tutto ciò che importano | Anche la prova su iPhone |
| Librerie, `app.config.ts`, icone | Tutto, e si ricompila la parte nativa per iPhone |
| Un file che nessuna regola conosce | Codice e giro completo |

- **Niente si ripete.** Una prova superata non riparte finché i suoi file restano identici, anche se nella stessa pull request cambia altro.
- **iPhone.** La parte nativa si compila solo quando cambia, riprendendo le librerie già compilate; il codice JavaScript si aggiunge ogni volta. Dopo l'unione, `main` ne tiene pronta una copia per le pull request successive.
- **Due versioni, un simulatore.** Sulla versione normale si fa tutto il percorso di accesso; quella a cui iOS nega il portachiavi deve aprirsi, riaprirsi e rispondere. Se si spegne lo strumento di prova, e non l'app, si rifà tutto una volta sola.
- **Prima di TestFlight** `scripts/si-puo-pubblicare.mjs` ferma la pubblicazione se la versione non è quella di `main`, se le sue prove non sono superate o se il database online non è aggiornato. Con «solo prova» avvisa e basta.
- **A mano** (Actions, Run workflow) si prova sempre tutto. In locale `node scripts/cosa-provare.mjs main` mostra cosa partirebbe.

## Da provare sui telefoni

I test di interfaccia girano sulla versione web dell'app, che ha le stesse schermate e la stessa logica. Non provano ciò che dipende dal telefono:

- notifiche push reali, che richiedono le tue chiavi Apple e Firebase, e il numero sull'icona
- il link di una convocazione toccato da una chat: serve la pagina `invite-site` online e `EXPO_PUBLIC_INVITE_HOST`
- l'arrivo delle email con i codici
- accesso con Google e Apple, che richiede le tue credenziali
- fotocamera, galleria, condivisione, calendario, vibrazione, barra di sistema, VoiceOver e TalkBack

Prima di invitare tutti fate una partita di prova in tre o quattro, con almeno un iPhone e un Android.

## Limiti noti

- Eliminando un account creato con Apple, il collegamento resta visibile nelle impostazioni Apple dell'utente: revocarlo richiede una chiave segreta sul server. Apple lo chiede per la pubblicazione aperta sull'App Store, quindi va aggiunto prima di quel passo.
- Il limite dell'anonimato dopo una riapertura è descritto in [Architettura](ARCHITETTURA.md).
- L'effetto smerigliato è vero su iOS; su Android è una trasparenza.
- L'interfaccia è solo in italiano.
