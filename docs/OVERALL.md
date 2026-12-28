# L'Overall

`Overall = 40 + 10 × (media − 4)`, cioè la media dei voti per dieci, fra 40 e 100. Chi viaggia sul 7 vale 70.

La media è pesata: **un voto pesa la metà dopo dodici partite votate**. Entrano solo i voti dei compagni, non i gol.

## Perché dodici

Simulazione su 3.000 giocatori e 40–45 partite ciascuno (`python3 scripts/overall-study.py`), ipotizzando che la media di una partita oscilli di 0,55 attorno al livello vero. Errori in punti Overall:

| Metodo | Errore se il livello è stabile | Ritardo 15 partite dopo un miglioramento | Effetto di un voto in più alla 40ª partita |
| --- | ---: | ---: | ---: |
| Media semplice | 0,68 | −3,32 | 0,25 |
| Ultime 10 partite | 1,37 | 0,02 | 1,00 |
| Dimezza ogni 8 | 0,94 | −1,28 | 0,86 |
| **Dimezza ogni 12** | **0,83** | **−1,85** | **0,62** |
| Dimezza ogni 20 | 0,75 | −2,43 | 0,45 |

La media semplice dopo un anno non si muove più. Le ultime dieci fanno sobbalzare la carta. Dodici sta in mezzo: segue chi migliora e resta credibile. È una simulazione, non una misura su partite reali.

## Provvisorio

Nessun voto, nessun Overall: si mostra un trattino. Sotto le **5 partite votate** è «provvisorio», perché con 5 partite l'errore medio è ancora di circa 2 punti (4,3 dopo una sola).

## Cosa si vede

Valore, variazione dell'ultima partita con il motivo, media delle ultime cinque pagelle e grafico storico. In classifica stagionale l'Overall usa solo le partite di quella stagione, quindi può differire da quello sulla carta; la schermata lo dice.

## Carte

| Carta | Quando |
| --- | --- |
| Maglia di prova | Meno di 5 partite votate |
| Tinta unita, con la fascia, a cerchi, a righe, a scacchi | Sotto 60, da 60, da 65, da 71, da 77 |
| Fratino | MVP dell'ultima partita votata |
| Maglia rosa | Primo per media voto nella stagione, con il minimo di partite |
| Traguardo | Numero tondo di presenze, gol, assist o MVP raggiunto nell'ultima partita |
| Stagione | Premio dell'ultima stagione chiusa |

Ognuno sceglie lo stile della sua carta, e gli altri la vedono così. **Classica** è quella di partenza, con i nomi qui sopra. **Ognissanti** è la maglia vera, bianca per chi gioca e nera per i portieri: tinta unita, gessata, prime foglie, fogliame, fiorita. Le soglie sono le stesse.

Se ne valgono più d'una vince la più rara: stagione, MVP, traguardo, maglia rosa, livello.
