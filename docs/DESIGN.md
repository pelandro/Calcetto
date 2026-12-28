# Sistema grafico

L'idea: la calma di un'app iOS ben fatta, con il campo da calcetto come unico elemento forte. Superfici chiare e larghe, angoli ampi, molta aria, e numeri come quelli stampati sulle maglie.

- **Prossima partita**: giorno e ora in alto, poi il campo visto dall'alto con un posto per giocatore. Chi c'è ha la sua faccia, i forse un punto di domanda, i posti liberi un cerchio tratteggiato. A squadre fatte ogni metà campo è una squadra. La disposizione sta in `src/domain/pitch.ts`.
- **Risultato**: i gol stanno sulla schiena di due maglie, una chiara e una scura.
- **Carte**: ognuna è una maglia, con nome e numero. Con una foto propria il viso esce dal colletto. L'Overall sta in uno scudetto, volutamente piccolo. I portieri sono in arancione. Colori e disegni in `src/components/card/kits.ts`.
- **Immagine**: un pallone sul sintetico blu, originale, generato da `scripts/pitch`. Fa da sfondo al benvenuto e alle carte condivise.
- **Blu del sintetico**: azioni, collegamenti, dati nei grafici. **Verde**: ciò che è andato bene, cioè voti da 7 in su, MVP, confronto vinto; mai cliccabile di suo. **Lime dei fratini**: stati attivi e ciò che tocca a te. **Arancio**: solo sotto la sufficienza e assenze.
- **Iniziali colorate**: chi non ha una foto ha sempre lo stesso colore, scelto dal suo profilo.
- **Figtree** per i testi. **Saira Extra Condensed** per i numeri che contano, ovunque: orari, risultati, voti, Overall, classifiche. Si usa con `src/ui/Num.tsx`; i numeri dentro una frase restano in Figtree.
- **Movimento** solo dove racconta qualcosa: la carta che si rivela dopo le pagelle, il voto che scatta sotto il dito. Rispetta «Riduci movimento».
- **Temi** chiaro e scuro, automatici con il telefono o scelti a mano.

Cinque schede: Home, Partite, Classifiche, Giocatori, Profilo. La barra è quella di sistema.

## Accessibilità

Aree da toccare di almeno 44 punti, etichette per i lettori di schermo, voto regolabile anche con i gesti di VoiceOver e TalkBack, testo ingrandibile. Le informazioni non dipendono mai dal solo colore.

Colori e misure stanno in `src/theme/tokens.ts`.
