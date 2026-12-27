"""Studio della formula dell'Overall.

Confronta quattro modi di trasformare le medie voto di partita in un Overall 40-100.
Uso: python3 scripts/overall-study.py

Modello: ogni giocatore ha un livello vero (media voto attesa) che resta fisso oppure
sale di mezzo voto a meta' carriera; la media di una partita oscilla attorno a quel livello.
"""
import random
from statistics import mean

random.seed(7)
PLAYERS, GAMES, NOISE = 3000, 60, 0.55  # 0.55 = oscillazione tipica della media di una partita


def ovr(avg):
    return max(40.0, min(100.0, 40 + 10 * (avg - 4)))


def career_mean(xs):
    return mean(xs)


def last_n(n):
    return lambda xs: mean(xs[-n:])


def decay(half_life):
    def f(xs):
        w = [0.5 ** ((len(xs) - 1 - i) / half_life) for i in range(len(xs))]
        return sum(a * b for a, b in zip(w, xs)) / sum(w)
    return f


MODELS = {
    "media carriera semplice": career_mean,
    "ultime 10 partite": last_n(10),
    "ponderata, dimezza ogni 8": decay(8),
    "ponderata, dimezza ogni 12": decay(12),
    "ponderata, dimezza ogni 20": decay(20),
}

print(f"{'modello':30} {'errore stabile':>15} {'errore crescita':>16} {'mossa 1 voto in piu':>20}")
print(f"{'':30} {'(punti OVR)':>15} {'(15 gare dopo)':>16} {'(alla 40a gara)':>20}")
for name, f in MODELS.items():
    stable, growth, move = [], [], []
    for _ in range(PLAYERS):
        level = random.gauss(6.5, 0.5)
        flat = [min(10, max(4, random.gauss(level, NOISE))) for _ in range(40)]
        stable.append(abs(ovr(f(flat)) - ovr(level)))
        up = [min(10, max(4, random.gauss(level + (0.5 if i >= 30 else 0), NOISE))) for i in range(45)]
        growth.append(ovr(f(up)) - ovr(level + 0.5))
        base = flat[:39] + [level]
        better = flat[:39] + [level + 1]
        move.append(ovr(f(better)) - ovr(f(base)))
    print(f"{name:30} {mean(stable):15.2f} {mean(growth):16.2f} {mean(move):20.2f}")

print("\nErrore medio con poche partite (media semplice), in punti Overall:")
for n in (1, 2, 3, 5, 8, 12):
    e = [abs(mean(random.gauss(0, NOISE) for _ in range(n))) * 10 for _ in range(20000)]
    print(f"  dopo {n:2} partite: {mean(e):.1f}")
