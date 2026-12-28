# Verifiche fatte e limiti

## Superate

| Verifica | Esito |
| --- | --- |
| Regole e permessi sul database vero (`npm run test:db`) | 37 su 37 |
| Calcoli dell'app (`npm test`) | 23 su 23 |
| Giro completo con l'interfaccia (`npm run test:e2e`) | 19 passaggi su 19 |
| TypeScript, lint, `expo-doctor` | Nessun errore, 20 controlli su 20 |
| Pacchetti JavaScript iOS e Android | Generati |
| Compilazione nativa Android | Riuscita: APK arm64 di 39 MB, non ancora avviato su un telefono |
| Database online | Migrazioni applicate, registrazione con codice attiva, tabelle chiuse agli estranei |
| Contrasto dei testi, chiaro e scuro | Almeno 4,5:1 |

**Il giro completo** usa due browser separati contro un Supabase locale: iscrizione, profilo, lega, invito aperto senza account, convocazione che compare all'altro senza ricaricare, risposta offline, ospite, squadre, risultato con autogol, bozza dopo la chiusura, voto offline, pubblicazione automatica, carta, due correzioni insieme, quote e conti, risultato da mandare nel gruppo, immagine da condividere, cambio stagione, due leghe, password dimenticata, eliminazione dell'account.

**I test sul database** coprono anche dieci conferme nello stesso istante, lista d'attesa, partite ricorrenti con cambio dell'ora, votazione scaduta con schede mancanti, giocatore che lascia la lega a votazione aperta, correzioni dopo la pubblicazione, cambio di ruolo, ultimo amministratore, permessi fra leghe, sulle quote e sulle foto, promemoria senza doppioni.

## Da provare sui telefoni

I test di interfaccia girano sulla versione web dell'app, che ha le stesse schermate e la stessa logica. Non provano ciò che dipende dal telefono:

- notifiche push reali, che richiedono le tue chiavi Apple e Firebase
- accesso con Google e Apple, che richiede le tue credenziali
- fotocamera, galleria, condivisione, calendario, vibrazione, barra di sistema, VoiceOver e TalkBack

Prima di invitare tutti fate una partita di prova in tre o quattro, con almeno un iPhone e un Android.

## Limiti noti

- Eliminando un account creato con Apple, il collegamento resta visibile nelle impostazioni Apple dell'utente: revocarlo richiede una chiave segreta sul server. Apple lo chiede per la pubblicazione aperta sull'App Store, quindi va aggiunto prima di quel passo.
- Il limite dell'anonimato dopo una riapertura è descritto in [Architettura](ARCHITETTURA.md).
- L'effetto smerigliato è vero su iOS; su Android è una trasparenza.
- L'interfaccia è solo in italiano.
