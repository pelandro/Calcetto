# L'Overall

Si parte da **60**. Ogni partita votata dà o toglie XP, e **50 XP valgono un punto**. Va da 40 a 99. Il numero sale solo quando il punto è completo.

| Voce | XP |
| --- | --- |
| Voto | 4 per ogni decimo di differenza fra il voto e il proprio livello: al 72 il voto alla pari è 7,2, mezzo voto sopra dà +20, mezzo sotto −20 |
| Partita giocata | +12 |
| Gol e assist | 32 e 20 divisi per i gol che una squadra segna di solito: con 5, +6 e +4 |
| MVP | +12 |
| Pochi gol subiti | Portiere fino a 48, difensore 32, centrocampista e jolly 12, in proporzione a quanti se ne subiscono meno del solito. Subirne di più non toglie nulla |

- Gol, assist, MVP e gol subiti insieme danno al massimo **+40**.
- Una partita sola sta fra **−50 e +100**: una serata storta costa al massimo un punto.
- Le **prime 5 partite valgono doppio**, perché il 60 iniziale è uguale per tutti e dice ancora poco. Fino ad allora l'Overall è «provvisorio».
- «Di solito» è la media delle ultime 20 partite, quella compresa. Finché sono meno di 5 si completa con 5 gol a squadra.
- Conta il ruolo giocato in quella partita.
- Senza abbastanza schede niente XP. Chi salta una partita non perde nulla.

I conti sono in `private.match_xp`; `match_ratings.xp` conserva le voci di ogni partita e la loro somma è sempre il totale. Ogni correzione ricalcola tutta la storia.

## Perché così

Se gli XP salissero soltanto, vincerebbe chi gioca di più. Contando il voto **rispetto al proprio livello**, più si sale più è difficile, e ognuno si ferma dove merita: `10 × voto + 3 + XP dal campo ÷ 4`.

Simulazione (`python3 scripts/overall-study.py`), con circa 5 gol a squadra. Sono ipotesi, non partite reali:

| Rendimento costante | Dopo 5 | 10 | 20 | 40 | Si ferma a |
| --- | ---: | ---: | ---: | ---: | ---: |
| Voto 5 | 56 | 55 | 54 | 53 | 53 |
| Voto 6 | 62 | 62 | 63 | 63 | 63 |
| Voto 6,8 | 68 | 69 | 71 | 73 | 73 |
| Difensore da 7,2 | 71 | 73 | 76 | 78 | 78 |
| Stella da 8 | 76 | 80 | 85 | 87 | 88 |
| Attaccante da 8,2, 2 gol e 1 assist | 77 | 82 | 86 | 90 | 90 |

Dopo 40 partite metà dei giocatori sta sotto 73, circa uno su sei arriva a 80 e uno su cento a 90. Le medie dei ruoli restano entro un punto.

## Cosa si vede

Numero, XP che mancano al prossimo punto, XP dell'ultima partita voce per voce, ultime cinque pagelle e grafico. In classifica stagionale ogni stagione riparte da 60 per tutti, quindi il numero può differire da quello sulla carta; la schermata lo dice.

## Carte

| Carta | Quando |
| --- | --- |
| Maglia di prova | Meno di 5 partite votate |
| Tinta unita, con la fascia, a cerchi, a righe, a scacchi | Sotto 64, da 64, da 70, da 76, da 82 |
| Fratino | MVP dell'ultima partita votata |
| Porcobaleno | Voto più basso dell'ultima partita votata, con la bandierina nel profilo e nelle pagelle. A pari merito tocca a tutti; se i voti sono tutti uguali a nessuno |
| Maglia rosa | Primo per media voto nella stagione, con il minimo di partite |
| Traguardo | Numero tondo di presenze, gol, assist o MVP raggiunto nell'ultima partita |
| Stagione | Premio dell'ultima stagione chiusa |

Ognuno sceglie lo stile della sua carta, e gli altri la vedono così. **Classica** è quella di partenza, con i nomi qui sopra. **Ognissanti** è la maglia vera, bianca per chi gioca e nera per i portieri: tinta unita, gessata, prime foglie, fogliame, fiorita. Le soglie sono le stesse.

Se ne valgono più d'una vince la più rara: stagione, MVP, voto più basso, traguardo, maglia rosa, livello.
