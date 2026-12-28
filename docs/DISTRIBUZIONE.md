# Metterla online

Servono account tuoi: Supabase, Expo, un servizio per spedire email, Google Play Console e Apple Developer Program. Gli ultimi due sono a pagamento. Prezzi e limiti cambiano, quindi controllali prima: [Supabase](https://supabase.com/pricing), [Expo](https://expo.dev/pricing), [Apple](https://developer.apple.com/programs/), [Google Play](https://play.google.com/console/signup).

Prima di pubblicare verifica anche che il nome «Terzo Tempo» sia libero, negli store e come marchio.

## 1. Database

Crea un progetto su Supabase in una regione europea, poi:

```bash
npx supabase login
npx supabase link --project-ref IL_TUO_PROGETTO
npx supabase db push
```

`db push` crea tabelle, permessi, funzioni, archivio foto e promemoria automatici.

Nel pannello, sezione Authentication:

1. **URL Configuration**: Site URL `terzotempo://`, Redirect URL `terzotempo://**`.
2. **Email**: codice di 6 cifre, password di almeno 8 caratteri. Copia i testi di `supabase/templates` nei modelli «Confirm signup» e «Reset password».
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

Le notifiche funzionano solo su telefoni veri e con una nuova build.

## 5. Accesso con Google e Apple

I pulsanti compaiono solo se attivi il metodo in Supabase, Authentication, Providers.

- **Google**: crea un client OAuth di tipo Web e usa come ritorno l'indirizzo mostrato da Supabase.
- **Apple su iPhone**: aggiungi l'identificativo dell'app fra i Client ID.
- **Apple su Android**: richiede anche un Services ID e un segreto che scade ogni sei mesi.

Se offri Google su iPhone, le regole dell'App Store chiedono un'alternativa come Apple: attivali insieme.

## 6. Link di invito cliccabili (facoltativo)

WhatsApp non rende cliccabili gli indirizzi `terzotempo://`, quindi il messaggio contiene sempre anche il codice. Per avere un link vero:

1. In `invite-site/.well-known` inserisci il Team ID Apple e l'impronta SHA-256 del certificato Android.
2. Pubblica `invite-site` su un hosting statico. I file `_redirects` e `_headers` valgono per Cloudflare Pages e Netlify.
3. Imposta `EXPO_PUBLIC_INVITE_HOST` con il dominio e crea una nuova build.

## 7. Store

Per la pubblicazione aperta servono schermate, descrizione e un'informativa sulla privacy online. Dati da dichiarare: email, nome, foto, contenuti dell'app, identificativo per le notifiche. Nessun tracciamento e nessuna pubblicità. L'eliminazione dell'account è in Profilo, Aspetto, account e privacy.

Per un gruppo di amici bastano TestFlight e l'APK, senza pubblicazione aperta.

## Aggiornamenti e copie di sicurezza

- Database: aggiungi una migrazione nuova e ripeti `npx supabase db push`. Non modificare quelle già applicate.
- App: ripeti la build.
- Copie: verifica cosa include il tuo piano. In ogni caso puoi esportare i dati con `npx supabase db dump --data-only -f copia.sql`.
