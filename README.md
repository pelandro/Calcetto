# Ognissanti FC

App nativa iOS e Android per il calcetto fra amici: convocazioni (anche con la data ai voti), formazione o due squadre quando si gioca fra di noi, risultato, pagelle (facoltative) con il racconto della partita, carte giocatore, Overall, classifiche, bilancio contro gli avversari, quote e stagioni. Ogni gruppo è una lega privata in cui si entra con un codice.

Expo (React Native, TypeScript) per l'app, Supabase (Postgres, accessi, aggiornamenti dal vivo, foto) per i dati. Non è un sito e non usa WebView.

## Provarla sul computer

Servono Node 22+, Docker e, per aprirla su un telefono o simulatore, Xcode 27 (SDK iOS 27) oppure Android Studio.

```bash
npm install
npm run db:start
cp .env.example .env.local
npm run demo
npm run ios        # oppure: npm run android
```

In `.env.local` vanno l'indirizzo e la chiave *publishable* mostrati da `npx supabase status`. Da un telefono vero usa l'IP del computer al posto di `127.0.0.1`.

`npm run demo` riempie **solo il database locale** con una lega di prova. Si entra con `demo@test.local`, password `calcetto-123`. L'app non contiene dati finti.

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Controlli statici |
| `npm test` | Regole di calcolo dell'app |
| `npm run test:db` | Regole, permessi e concorrenza sul database vero |
| `npm run test:e2e` | Due persone usano l'app dall'iscrizione alla cancellazione (serve Playwright) |
| `npm run db:reset` | Ricrea il database locale da zero |
| `npm run db:types` | Rigenera i tipi TypeScript dopo una migrazione |
| `npm run db:funzioni` | Scrive in `dist/funzioni.sql` le funzioni del database come sono adesso |

## Come si aggiorna

Ogni modifica passa da una pull request verso `main`. GitHub esegue da solo le prove (codice, database, giro completo e, se cambia la parte nativa, iPhone simulato) e la richiesta si unisce solo quando sono tutte verdi. La pubblicazione su TestFlight, il file APK per Android e l'aggiornamento del database online si avviano a mano dalla scheda Actions.

## Dove sta cosa

- `src/app` schermate, `src/components` pezzi di dominio, `src/ui` componenti di base, `src/theme` colori e caratteri
- `src/domain` regole pure, `src/data` letture, scritture e aggiornamenti dal vivo
- `supabase/migrations` tutto il backend: tabelle, permessi, funzioni, promemoria
- `invite-site` pagina facoltativa per i link di invito

## Documenti

- [Metterla online, passo per passo](docs/DISTRIBUZIONE.md)
- [Ricerca sulle app esistenti](docs/RICERCA.md)
- [Architettura, dati e sicurezza](docs/ARCHITETTURA.md)
- [Come si calcola l'Overall](docs/OVERALL.md)
- [Sistema grafico](docs/DESIGN.md)
- [Verifiche fatte e limiti](docs/VERIFICHE.md)
