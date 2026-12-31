# L'Overall

Si parte da **60**. Ogni partita votata dà o toglie XP, e **50 XP valgono un punto**. Va da 40 a 99. Il numero sale solo quando il punto è completo.

I pesi sono pensati per chi gioca **meno di una volta a settimana**: in 10-15 partite si arriva al proprio livello.

| Voce | XP |
| --- | --- |
| Voto | 5 per ogni decimo di differenza fra il voto e il proprio livello: al 72 il voto alla pari è 7,2, mezzo voto sopra dà +25, mezzo sotto −25 |
| Partita giocata | +15 |
| Gol e assist | 40 e 25 divisi per i gol che una squadra segna di solito: con 5, +8 e +5 |
| MVP | +15 |
| Pochi gol subiti | Portiere fino a 60, difensore 40, centrocampista e jolly 15, in proporzione a quanti se ne subiscono meno del solito. Subirne di più non toglie nulla |

- Gol, assist, MVP e gol subiti insieme danno al massimo **+50**.
- Una partita sola sta fra **−60 e +125**: una serata storta costa poco più di un punto, una grande ne vale due e mezzo.
- Le **prime 5 partite valgono doppio**, perché il 60 iniziale è uguale per tutti e dice ancora poco. Fino ad allora l'Overall è «provvisorio».
- «Di solito» è la media delle ultime 20 partite, quella compresa. Finché sono meno di 5 si completa con 5 gol a squadra.
- Conta il ruolo giocato in quella partita.
- Senza abbastanza schede niente XP. Chi salta una partita non perde nulla.
- In un gruppo che non vota l'Overall resta a 60 e le squadre si equilibrano sui ruoli; presenze, gol, assist, vittorie, serie e record si contano lo stesso.

I conti sono in `private.match_xp`; `match_ratings.xp` conserva le voci di ogni partita e la loro somma è sempre il totale. Ogni correzione ricalcola tutta la storia.

## Stagione nuova

Non si torna a 60 e non si resta dove si era: si riparte nel mezzo, e il vantaggio si accumula.

> partenza nuova = 60 + metà di (fine − 60) + il 40% di (partenza vecchia − 60)

| Chiude ogni stagione a | 2ª stagione da | 3ª da | 4ª da | 5ª da |
| ---: | ---: | ---: | ---: | ---: |
| 50 | 55 | 53 | 52 | 52 |
| 70 | 65 | 67 | 68 | 68 |
| 80 | 70 | 74 | 76 | 76 |
| 90 | 75 | 81 | 83 | 84 |
| 95 | 78 | 85 | 88 | 89 |

- Chi era a 90 riparte comunque più forte di chi era a 70, ma il 90 va rimeritato.
- Due stagioni alte di fila fanno ripartire la terza da molto più su. Il tetto resta sotto il livello raggiunto.
- Chi salta una stagione intera tiene la partenza e perde un decimo del vantaggio.
- L'Overall è uno solo: quello sulla carta, in classifica e per fare le squadre. In una stagione chiusa resta quello con cui è finita.

La regola è in `private.season_start`; le partenze di ogni stagione sono in `private.season_starts`, e si ricalcolano insieme al resto.

## Perché così

Se gli XP salissero soltanto, vincerebbe chi gioca di più. Contando il voto **rispetto al proprio livello**, più si sale più è difficile, e ognuno si ferma dove merita: `10 × voto + 3 + XP dal campo ÷ 5`.

Simulazione (`python3 scripts/overall-study.py`), con circa 5 gol a squadra. Sono ipotesi, non partite reali:

| Rendimento costante | Dopo 5 | 10 | 20 | 40 | Si ferma a |
| --- | ---: | ---: | ---: | ---: | ---: |
| Voto 5 | 55 | 54 | 53 | 53 | 53 |
| Voto 6 | 62 | 62 | 63 | 63 | 63 |
| Voto 6,8 | 68 | 70 | 72 | 72 | 73 |
| Difensore da 7,2 | 72 | 74 | 77 | 78 | 78 |
| Stella da 8 | 78 | 82 | 85 | 87 | 87 |
| Attaccante da 8,2, 2 gol e 1 assist | 79 | 83 | 87 | 89 | 89 |

Dopo 20 partite metà dei giocatori sta sotto 72, circa uno su sette arriva a 80 e meno di uno su cento a 90. Le medie dei ruoli restano entro un punto.

## Cosa si vede

Numero, XP che mancano al prossimo punto, XP dell'ultima partita voce per voce, ultime cinque pagelle e grafico. A stagione appena iniziata la Home dice da quanto si riparte, e nel profilo ogni stagione mostra da dove si è partiti e dove si è arrivati.

## Carte

| Carta | Quando |
| --- | --- |
| Maglia di prova | Meno di 5 partite votate |
| Tinta unita, con la fascia, a cerchi, a righe, a scacchi | Sotto 64, da 64, da 70, da 76, da 82 |
| Fratino | MVP dell'ultima partita votata |
| Porcobaleno | Solo se la lega lo accende (all'inizio è spento). Voto più basso dell'ultima partita votata, con la bandierina nel profilo e nelle pagelle. A pari merito tocca a tutti; se i voti sono tutti uguali a nessuno |
| Maglia rosa | Primo per media voto nella stagione, con il minimo di partite |
| Traguardo | Numero tondo di presenze, gol, assist o MVP raggiunto nell'ultima partita |
| Stagione | Premio dell'ultima stagione chiusa |

Ognuno sceglie lo stile della sua carta, e gli altri la vedono così. **Classica** è quella di partenza, con i nomi qui sopra. **Ognissanti** è la maglia vera, bianca per chi gioca e nera per i portieri: tinta unita, gessata, prime foglie, fogliame, fiorita. Le soglie sono le stesse.

Se ne valgono più d'una vince la più rara: stagione, MVP, voto più basso, traguardo, maglia rosa, livello.
