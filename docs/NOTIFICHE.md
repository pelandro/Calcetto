# Attivare le notifiche sul telefono

Finché non sono attive, gli avvisi si leggono solo nella campanella della Home. Si fa una volta sola, tutto dal browser. I segreti vanno solo nei posti indicati: mai nel codice, mai in chat.

Serve un account gratuito su [expo.dev](https://expo.dev), che fa da postino. Per Android serve anche [Firebase](https://console.firebase.google.com) (gratuito); per iPhone basta l'account Apple Developer che usi già.

## 1. Expo (serve a tutti)

1. Su expo.dev crea un progetto e chiamalo `ognissanti`.
2. Copia il **Project ID** (un codice tipo `xxxxxxxx-xxxx-…`).
3. Su GitHub: **Settings, Secrets and variables, Actions, Variables, New repository variable**. Nome `EAS_PROJECT_ID`, valore quel codice.

Lascia spenta l'opzione «Enhanced security for push notifications»: il database spedisce senza chiave.

## 2. Android

1. Su Firebase: **Aggiungi progetto** (Analytics non serve), poi **Aggiungi app, Android**, con il nome pacchetto `it.terzotempo.app`.
2. Scarica `google-services.json`. Su GitHub: **Secrets and variables, Actions, New repository secret**, nome `GOOGLE_SERVICES_JSON`, valore **tutto il contenuto** del file.
3. Su Firebase: **Impostazioni progetto, Account di servizio, Genera nuova chiave privata**. Scarica il file.
4. Su expo.dev, nel progetto: **Credentials, Android**, aggiungi l'identificativo `it.terzotempo.app`, poi **FCM V1 service account key** e carica il file del punto 3. Poi cancellalo dal computer.

## 3. iPhone

1. Su [developer.apple.com](https://developer.apple.com/account/resources/authkeys/list): **Keys**, tasto **+**, spunta **Apple Push Notifications service (APNs)**. Scarica il file `.p8` (si può scaricare una volta sola) e segna **Key ID** e **Team ID**.
2. Su expo.dev, nel progetto: **Credentials, iOS**, aggiungi l'identificativo `it.terzotempo.app`, poi **Push Notifications key** e carica il file con Key ID e Team ID.

## 4. Nuove versioni dell'app

Le notifiche entrano nell'app solo con una build fatta **dopo** i passi qui sopra: avvia **Android** e **TestFlight** da Actions.

I promemoria per rispondere partono solo fra le 9 e le 22, quello della partita fra le 7 e le 23, con l'ora della lega.

Per controllare: apri l'app, **Profilo, Impostazioni, Notifiche** e tocca **Attiva**. Se trovi scritto «Su questa versione gli avvisi non fanno suonare il telefono», la build è di prima oppure manca uno dei valori.
