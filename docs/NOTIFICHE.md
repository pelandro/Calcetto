# Attivare le notifiche sul telefono

Finché non sono attive, gli avvisi si leggono solo nella campanella della Home. Si fa una volta sola, tutto dal browser. I segreti vanno solo nei posti indicati: mai nel codice, mai in chat.

Le notifiche partono dal tuo database e vanno dritte ad Apple (iPhone) e Google (Android), senza altri servizi. Per iPhone basta l'account Apple Developer che usi già; per Android serve un progetto [Firebase](https://console.firebase.google.com), gratuito. Le due cose sono indipendenti: si può fare anche una sola.

Tutti i valori vanno su GitHub, in **Settings, Secrets and variables, Actions, Secrets, New repository secret**.

## iPhone

1. Su [developer.apple.com, Keys](https://developer.apple.com/account/resources/authkeys/list): tasto **+**, dai un nome, spunta **Apple Push Notifications service (APNs)** e premi **Configure**. Come ambiente scegli quello che comprende la produzione (**Sandbox & Production**), come tipo **Team Scoped**.
2. Scarica il file `.p8`: si può scaricare **una volta sola**. Apple permette poche chiavi di questo tipo, quindi conservalo.
3. Crea tre segreti su GitHub:

| Nome | Valore |
|---|---|
| `APNS_KEY_P8` | tutto il contenuto del file `.p8`, comprese le righe BEGIN e END |
| `APNS_KEY_ID` | il **Key ID** della chiave (è anche nel nome del file, `AuthKey_XXXXXXXXXX.p8`) |
| `APPLE_TEAM_ID` | il **Team ID**, in [Membership details](https://developer.apple.com/account) |

Se dal telefono il file `.p8` non si apre, rinominalo in `.txt`.

## Android

1. Su Firebase: **Aggiungi progetto** (Analytics non serve), poi **Aggiungi app, Android**, con il nome pacchetto `it.terzotempo.app`. Scarica `google-services.json`.
2. Sempre su Firebase: **Impostazioni progetto, Account di servizio, Genera nuova chiave privata**. Scarica il file.
3. Crea due segreti su GitHub, poi cancella il file del punto 2 dal dispositivo:

| Nome | Valore |
|---|---|
| `GOOGLE_SERVICES_JSON` | tutto il contenuto di `google-services.json` |
| `FCM_SERVICE_ACCOUNT` | tutto il contenuto della chiave dell'account di servizio |

## Accendere

Il token `SUPABASE_ACCESS_TOKEN` deve avere anche i permessi **Edge Functions** e **Edge Functions secrets**, in lettura e scrittura ([Distribuzione](DISTRIBUZIONE.md)).

1. Su GitHub, **Actions**, avvia **Configura Supabase**. Consegna le chiavi al database e le prova: nel riepilogo deve comparire «chiavi accettate, notifiche attive» per ogni telefono configurato. Se una chiave è sbagliata, lo dice lì.
2. Avvia **TestFlight** e, per Android, **Android**: l'app installata prima di questi passi va aggiornata.
3. Apri l'app e tocca **Attiva le notifiche** (nella Home, oppure **Profilo, Impostazioni, Notifiche**).

Se cambi o revochi una chiave, aggiorna il segreto e riavvia **Configura Supabase**.

## Quando arrivano

Entro mezzo minuto circa dal fatto. I promemoria per rispondere partono solo fra le 9 e le 22, quello della partita fra le 7 e le 23, con l'ora della lega. Ognuno sceglie in **Impostazioni, Notifiche** quali far suonare; tutte restano leggibili nella campanella.
