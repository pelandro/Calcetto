# Metterla online

Servono account tuoi: Supabase, Expo, un servizio per spedire email, Google Play Console e Apple Developer Program. Gli ultimi due sono a pagamento. Prezzi e limiti cambiano, quindi controllali prima: [Supabase](https://supabase.com/pricing), [Expo](https://expo.dev/pricing), [Apple](https://developer.apple.com/programs/), [Google Play](https://play.google.com/console/signup).

Il nome su App Store Connect è «Ognissanti FC». Prima di una pubblicazione aperta verifica che sia libero anche come marchio e su Google Play. L'identificativo tecnico resta `it.terzotempo.app`: è già registrato sull'account Apple e chi usa l'app non lo vede.

## Da GitHub, senza installare niente

È la strada scelta per questo progetto: tutto dal browser, gratis finché il repository è pubblico. I segreti si inseriscono in GitHub, **Settings, Secrets and variables, Actions, New repository secret**. Non vanno mai nel codice.

**Database.** Crea il progetto Supabase in una regione europea, poi aggiungi:

| Segreto | Dove si trova |
| --- | --- |
| `SUPABASE_PROJECT_ID` | Project Settings, General, Project ID |
| `SUPABASE_DB_PASSWORD` | La password scelta alla creazione |
| `SUPABASE_ACCESS_TOKEN` | [Access tokens](https://supabase.com/dashboard/account/tokens), limitato a questo progetto: Project settings e Auth config in lettura e scrittura, API keys e API key secrets in sola lettura |
| `SMTP_USER` | L'indirizzo Gmail che spedisce i codici |
| `SMTP_PASS` | Una [password per app](https://myaccount.google.com/apppasswords) di quella casella; richiede la verifica in due passaggi |

Avvia **Actions, Configura Supabase, Run workflow**. Si può ripetere quando si vuole: applica solo le novità.

**iPhone.** In App Store Connect, Utenti e accessi, Integrazioni, crea una chiave API con ruolo **Admin** e aggiungi `ASC_KEY_ID`, `ASC_ISSUER_ID` e `ASC_KEY_P8` (tutto il contenuto del file `.p8`). Poi avvia **TestFlight**. La prima volta registra l'identificativo e si ferma chiedendo di creare l'app in App Store Connect: creala e rilancia. Con l'opzione **solo prova** il flusso compila, firma e fa controllare l'app ad Apple senza caricarla, poi elimina il certificato.

**Android.** Avvia **Android**: non serve nessun segreto in più. A fine corsa, in fondo alla pagina dell'esecuzione, c'è `OgnissantiFC-android` con il file APK da mandare agli amici; chi lo apre deve permettere l'installazione da quella fonte. È fatto per i telefoni a 64 bit, cioè quasi tutti: a chi vede «app non installata» su un telefono molto vecchio manda quello di `OgnissantiFC-android-telefoni-vecchi`. Il flusso prova l'app in un telefono simulato: il file da distribuire si apre e mostra l'accesso, e una seconda copia, collegata a un database di prova, viene usata dentro. La chiave che firma l'app si crea da sola la prima volta e resta nel Vault cifrato del database (`android_signing_key`): non eliminarla, o gli aggiornamenti non si installeranno più sopra la versione vecchia.

**Copia di sicurezza.** Aggiungi il segreto `BACKUP_PASSWORD`: una frase lunga almeno 20 caratteri, casuale e conservata anche fuori da GitHub, perché **senza quella la copia non si apre più**. Da quel momento **Copia di sicurezza** gira ogni lunedì, e quando vuoi a mano. Il file resta 60 giorni in fondo alla pagina dell'esecuzione: è cifrato perché in un repository pubblico può scaricarlo chiunque. Senza il segreto il flusso non fa niente. GitHub sospende i flussi programmati dopo 60 giorni senza modifiche al repository: arriva un'email, si riattiva con un clic.

**Ripristinare una copia.** Avvia **Ripristina una copia**:

1. **Prova.** Lascia tutto com'è e premi Run workflow. Apre l'ultima copia, la carica in un database di prova, la porta alle tabelle di oggi e controlla di poter scrivere online. Non cambia niente: conviene farla ogni tanto, perché dice se la copia funziona davvero. Per un'altra copia scrivi la sua data (`2026-12-28`).
2. **Ripristino.** Rifai lo stesso, metti la spunta su **Sostituisci davvero i dati online** e scrivi `RIPRISTINA`. I dati online tornano **esattamente** quelli della copia: ciò che è successo dopo sparisce. Prima se ne salva una copia; se qualcosa non torna, online resta tutto com'era.
3. **Per annullare**, rifai il ripristino mettendo nella casella della copia il numero scritto alla fine dell'esecuzione.

Dopo un ripristino qualcuno potrebbe dover rifare l'accesso, e le votazioni nel frattempo scadute si chiudono da sole. Le foto non sono nella copia: restano quelle che ci sono online. Se il progetto Supabase è andato perso, creane uno nuovo, aggiorna i Secrets, avvia **Configura Supabase**, poi il ripristino e infine **TestFlight** e **Android**, perché l'app deve conoscere il nuovo indirizzo; le foto e la chiave che firma l'app Android non si recuperano.

**Notifiche.** Si attivano una volta sola, con account tuoi: i passi sono in [Notifiche](NOTIFICHE.md).

Il flusso **Prova iOS** apre l'app in un simulatore, senza chiavi: parte da solo quando serve (vedi [Verifiche](VERIFICHE.md)).

Quello che segue è la strada alternativa, dal proprio computer.

## 1. Database

Crea un progetto su Supabase in una regione europea, poi:

```bash
npx supabase login
npx supabase link --project-ref IL_TUO_PROGETTO
npx supabase db push
```

`db push` crea tabelle, permessi, funzioni, archivio foto e promemoria automatici.

Nel pannello, sezione Authentication:

1. **URL Configuration**: Site URL `ognissanti://`, Redirect URL `ognissanti://**`.
2. **Email**: codice di 6 cifre, password di almeno 8 caratteri. Copia i testi di `supabase/templates` nei modelli «Confirm signup», «Reset password» e «Change email address», e lascia attiva la conferma su entrambi gli indirizzi.
3. **SMTP**: inserisci i dati del tuo servizio email. Senza, Supabase spedisce pochissimi messaggi e i tuoi amici non riceverebbero il codice.

Il piano gratuito mette in pausa i progetti inattivi: per un gruppo che gioca di rado tienilo d'occhio.

## 2. App

Crea `.env.local` con indirizzo del progetto e chiave **publishable** (mai quella «secret»).

```bash
npx eas-cli login
npx eas-cli init
```

Copia l'identificativo ottenuto in `EAS_PROJECT_ID` dentro `app.config.ts`: serve anche alle notifiche. Poi salva `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_KEY` negli ambienti `preview` e `production`:

```bash
npx eas-cli env:create
```

Se `it.terzotempo.app` è già preso, cambia `APP_ID` in `app.config.ts` prima della prima pubblicazione.

## 3. Prova sui vostri telefoni

Android, un file APK da mandare nel gruppo:

```bash
npx eas-cli build --profile preview --platform android
```

iPhone, tramite TestFlight:

```bash
npx eas-cli build --profile production --platform ios
```

```bash
npx eas-cli submit --platform ios
```

La build iOS avviene sui Mac di Expo, non ne serve uno tuo.

## 4. Notifiche

- **iOS**: `eas-cli build` propone di creare la chiave push. Accetta.
- **Android**: crea un progetto Firebase con lo stesso identificativo dell'app, metti `google-services.json` nella cartella principale e carica la chiave dell'account di servizio con `npx eas-cli credentials`. La chiave dell'account di servizio è segreta e non va nel repository.

Se invece compili da GitHub, segui [Notifiche](NOTIFICHE.md).

Le notifiche funzionano solo su telefoni veri e con una nuova build.

## 5. Accesso con Google e Apple

I pulsanti compaiono solo se attivi il metodo in Supabase, Authentication, Providers.

- **Google**: crea un client OAuth di tipo Web e usa come ritorno l'indirizzo mostrato da Supabase.
- **Apple su iPhone**: aggiungi l'identificativo dell'app fra i Client ID.
- **Apple su Android**: richiede anche un Services ID e un segreto che scade ogni sei mesi.

Se offri Google su iPhone, le regole dell'App Store chiedono un'alternativa come Apple: attivali insieme.

## 6. Link di invito cliccabili (facoltativo)

WhatsApp non rende cliccabili gli indirizzi `ognissanti://`, quindi senza un sito il messaggio contiene solo il codice. La paginetta in `invite-site` dà un link vero, che apre l'app se c'è e mostra il codice se manca. I file in `.well-known` sono già compilati con il Team ID Apple e l'impronta del certificato Android: vanno rifatti solo se cambiano identificativo dell'app, account Apple o chiave di firma.

1. Su Cloudflare: **Workers & Pages, Create application, From Git repository, GitHub**, scegli il repository. **Project name** `ognissanti` (deve essere uguale a `name` in `invite-site/wrangler.jsonc`), ramo `main`, **Build command** vuoto, **Deploy command** `npx wrangler deploy`, **Root directory** `invite-site`. Poi **Save and Deploy**. L'indirizzo è `ognissanti.TUO-ACCOUNT.workers.dev` e ogni unione in `main` aggiorna il sito da sola.
2. Su GitHub: **Settings, Secrets and variables, Actions, Variables**: crea `EXPO_PUBLIC_INVITE_HOST` con il solo dominio, per esempio `ognissanti.TUO-ACCOUNT.workers.dev`.
3. Avvia **TestFlight** (e **Android**): il dominio entra nell'app solo con una build nuova. Il sito deve essere già online quando la si installa.

Su un altro servizio serve una regola che risponda con `index.html` a tutti gli indirizzi `/join/...`.

### Contro la pausa di Supabase

Supabase mette in pausa i progetti gratuiti che per una settimana ricevono poche richieste, per esempio d'estate: l'app smette di funzionare finché non lo riattivi dal pannello (**Resume project**, entro un anno; i dati restano). Il sito degli inviti lo evita facendo una domanda al database sei volte al giorno, senza leggere dati. Serve una volta sola:

1. In Supabase, pulsante **Connect** in alto: copia il **Project URL** e la **Publishable key** (la trovi anche in **Project Settings, API Keys**). Non la chiave `secret`.
2. Su Cloudflare: **Workers & Pages, ognissanti, Settings, Variables and Secrets, Add**. Due voci di tipo **Secret**: `SUPABASE_URL` e `SUPABASE_KEY`. Poi **Deploy**.
3. Apri `https://ognissanti.TUO-ACCOUNT.workers.dev/controllo`: deve rispondere «Tutto a posto». Se vedi la pagina degli inviti, la modifica non è ancora pubblicata. Se dice «Il database risponde 404», avvia **Configura Supabase**; se dice 401, ricontrolla la chiave.

Il controllo parte da solo e non si spegne se il repository resta fermo, a differenza dei lavori programmati di GitHub. Se il progetto rischia comunque la pausa, Supabase avvisa per email circa una settimana prima: basta aprire il pannello.

## 7. Store

Per la pubblicazione aperta servono schermate, descrizione e un'informativa sulla privacy online. Dati da dichiarare: email, nome, foto, contenuti dell'app, identificativo per le notifiche, dati sugli errori. Nessun tracciamento e nessuna pubblicità. L'eliminazione dell'account è in Profilo, Aspetto, account e privacy.

Per un gruppo di amici bastano TestFlight e l'APK, senza pubblicazione aperta.

## Aggiornamenti e copie di sicurezza

- Database: aggiungi una migrazione nuova e ripeti `npx supabase db push`. Non modificare quelle già applicate.
- App: ripeti la build, **sempre dopo il database**. L'app nuova usa funzioni che il database vecchio non ha; l'app vecchia continua invece a funzionare con quello nuovo.
- Copie: il flusso **Copia di sicurezza** descritto sopra. Contiene account e tutti i dati della lega; non contiene i file delle foto e la chiave che firma l'app Android, che sta nel Vault: esportane una copia a parte.

**Ripristinare una copia.** Su un progetto Supabase vuoto a cui sono già state applicate le migrazioni. L'indirizzo del database è nel pannello, pulsante Connect:

```bash
gpg --decrypt --output copia.sql copia-2026-12-28.sql.gpg
```

```bash
psql "INDIRIZZO_DEL_DATABASE" -v ON_ERROR_STOP=1 -f copia.sql
```

Gli account conservano email e password; ognuno dovrà rientrare. Cancella `copia.sql` appena finito: è in chiaro.
