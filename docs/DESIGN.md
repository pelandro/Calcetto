# Sistema grafico

L'idea: la calma di un'app iOS ben fatta, con il campo da calcetto come unico elemento forte. Superfici chiare e larghe, angoli ampi, numeri grandi e leggeri, molta aria.

- **Immagine**: un pallone sul sintetico blu, originale, generato da `scripts/pitch`. Apre la prossima partita, il benvenuto e le carte condivise.
- **Blu del sintetico**: azioni, collegamenti, dati nei grafici. **Verde**: ciò che è andato bene, cioè voti da 7 in su, MVP, confronto vinto; mai cliccabile di suo. **Lime dei fratini**: stati attivi e ciò che tocca a te. **Arancio**: solo sotto la sufficienza e assenze.
- **Iniziali colorate**: chi non ha una foto ha sempre lo stesso colore, scelto dal suo profilo.
- **Figtree** per tutta l'interfaccia. **Big Shoulders** solo sulle carte, come i numeri stampati sulle maglie.
- **Angoli a lunetta** solo sulle carte, così restano l'oggetto speciale.
- **Movimento** solo dove racconta qualcosa: la carta che si rivela dopo le pagelle, il voto che scatta sotto il dito. Rispetta «Riduci movimento».
- **Temi** chiaro e scuro, automatici con il telefono o scelti a mano.

Cinque schede: Home, Partite, Classifiche, Giocatori, Profilo. La barra è quella di sistema.

## Accessibilità

Aree da toccare di almeno 44 punti, etichette per i lettori di schermo, voto regolabile anche con i gesti di VoiceOver e TalkBack, testo ingrandibile. Le informazioni non dipendono mai dal solo colore.

Colori e misure stanno in `src/theme/tokens.ts`.
