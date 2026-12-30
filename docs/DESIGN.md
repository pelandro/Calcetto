# Sistema grafico

L'idea: la calma di un'app iOS ben fatta, con il campo da calcetto come unico elemento forte. Superfici chiare e larghe, angoli ampi, molta aria, e numeri come quelli stampati sulle maglie.

- **La nostra squadra**: l'app è di chi la usa. Il campo mostra solo la nostra metà, con la porta in basso; gli avversari sono un nome e i gol che ci hanno fatto. Compaiono come squadra solo se uno dei nostri gioca con loro, o quando si gioca fra di noi: allora i campi sono due, Chiari e Scuri.
- **Prossima partita**: giorno e ora in alto, poi il campo con un posto per giocatore. Chi c'è ha la sua immagine, i forse un punto di domanda, i posti liberi un cerchio tratteggiato. Ognuno finisce da solo nel suo ruolo e il modulo proposto è quello che ne mette di più al posto giusto; poi si tocca e si sposta. Moduli, posti e scambi stanno in `src/domain/lineup.ts`.
- **Risultato**: i gol stanno sulla schiena di due maglie, una chiara e una scura.
- **Carte**: metà immagine, metà maglia, divise da un taglio obliquo. L'immagine è libera: una foto, uno stemma, quello che si vuole; se manca c'è la sigla. L'Overall è il numero più grande, su un gagliardetto con ruolo e sigla. Sotto il nome vengono gol, assist e MVP, poi età, piede, presenze e media: chi non scrive un dato non si ritrova un buco. La carta classica è granata con il filo d'oro, quella dei portieri nera. Chi non ha un'immagine ci mette il numero di maglia; con l'immagine il numero sta in un angolo. Colori e disegni in `src/components/card/kits.ts`, misure in `geometry.ts`.
- **Immagine**: un pallone bianco e oro sul sintetico granata, originale, generato da `scripts/pitch`. Fa da sfondo al benvenuto e al sito degli inviti.
- **Ognissanti**: stemma, granata, oro e foglie vengono dalle maglie vere (disegni in `scripts/club`). Li portano il risultato, i giocatori in campo, il riassunto di stagione, le icone e tutto ciò che si manda nel gruppo. Le foglie sono un motivo: tenui, in un angolo, mai sopra una foto.
- **Granata**: azioni e scelte attive. **Oro**: ciò che ti riguarda o è da notare, cioè MVP, «Tu», collegamenti e dati nei grafici sul fondo scuro. **Verde**: ci sono, pagato, vinta, voti da 7 in su; mai cliccabile di suo. **Oro chiaro e pieno**: una cosa sola, tocca a te (la risposta che manca, le pagelle da fare); il riquadro granata annuncia invece le pagelle uscite. **Arancio**: solo sotto la sufficienza e assenze. Il campo è verde sintetico, neutro.
- **Iniziali colorate**: chi non ha una foto ha sempre lo stesso colore, scelto dal suo profilo.
- **Figtree** per i testi. **Saira Extra Condensed** per i numeri che contano, ovunque: orari, risultati, voti, Overall, classifiche. Si usa con `src/ui/Num.tsx`; i numeri dentro una frase restano in Figtree.
- **Movimento** solo dove racconta qualcosa: la carta che si rivela dopo le pagelle, il voto che scatta sotto il dito. Rispetta «Riduci movimento».
- **Temi** chiaro e scuro, automatici con il telefono o scelti a mano.

Cinque schede: Home, Partite, Classifiche, Giocatori, Profilo. La barra è quella di sistema. Nel profilo le impostazioni stanno nell'ingranaggio in alto e i numeri in tre schede: la stagione, di sempre, le partite.

**La Home segue la partita.** Finita la partita, chi organizza trova «Com'è finita?» e gli altri sanno che le pagelle stanno arrivando. Salvato il risultato, «Fai le pagelle» sta sopra a tutto finché manca la tua scheda; dopo, l'ultima partita resta prima della prossima e dice chi manca, fino alla pubblicazione.

## Pulsanti

- Una sola azione piena per schermata: quella che ci si aspetta lì. Le altre sono grigie o righe di un elenco. Nella partita da giocare cambia con il momento: manda la convocazione, fai le squadre, inserisci il risultato.
- Una destinazione, un solo comando. Se la carta o la riga si tocca, non serve un pulsante «Apri» accanto.
- La matita in alto modifica sempre la partita, da giocare o giocata.
- Rosso senza fondo apre un'azione che toglie qualcosa; rosso pieno la conferma, dove si deve scrivere una parola.
- La freccia a destra vuol dire «apre un'altra schermata»: non c'è sulle righe che fanno qualcosa subito.

## Accessibilità

Aree da toccare di almeno 44 punti, etichette per i lettori di schermo, voto regolabile anche con i gesti di VoiceOver e TalkBack, testo ingrandibile. Le informazioni non dipendono mai dal solo colore.

Colori e misure stanno in `src/theme/tokens.ts`.
