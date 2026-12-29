"""Studio dell'Overall a esperienza.

Simula squadre di sette, ognuno con un livello vero, un ruolo e la sua frequenza, e controlla quattro cose:
che nessun ruolo sia favorito, quanto spesso si arriva a 80 e a 90, quanto spesso scattano i limiti per partita,
e da dove si riparte stagione dopo stagione.
Le regole sono le stesse di private.match_xp e private.season_start. Uso: python3 scripts/overall-study.py
"""
import math
import random
from statistics import mean

random.seed(11)
ROLES = ["POR", "DIF", "DIF", "CEN", "CEN", "ATT", "ATT"]
GOALS = {"POR": .02, "DIF": .08, "CEN": .14, "ATT": .27}  # quota dei gol di squadra, ipotizzata
ASSISTS = {"POR": .05, "DIF": .10, "CEN": .21, "ATT": .165}
DEFENSE = {"POR": 60, "DIF": 40, "CEN": 15, "ATT": 0}
STEPS = (5, 10, 20, 40)


def poisson(rate):
    limit, k, p = math.exp(-rate), 0, 1.0
    while True:
        p *= random.random()
        if p <= limit:
            return k
        k += 1


def field_xp(role, goals, assists, conceded, par, mvp):
    return round(40 * goals / par) + round(25 * assists / par) + round(DEFENSE[role] * max(0, 1 - conceded / par)) + 15 * mvp


def play(overall, rated, rating, field):
    """Ritorna il nuovo Overall e gli XP prima dei limiti."""
    raw = round(5 * (10 * rating - overall)) + 15 + min(50, field)
    xp = max(-60, min(125, raw)) * (2 if rated < 5 else 1)
    return min(99, max(40, overall + xp / 50)), raw


def simulate(usual, teams=500, games=45):
    after, by_role, raws = {n: [] for n in STEPS}, {r: [] for r in GOALS}, []
    for _ in range(teams):
        level = [min(8.6, max(4.8, random.gauss(6.7, .6))) for _ in ROLES]
        presence = [random.uniform(.5, 1) for _ in ROLES]
        overall, rated, scored = [60.0] * 7, [0] * 7, []
        share = [max(.005, GOALS[r] * (1 + .7 * (l - 6.7))) for r, l in zip(ROLES, level)]
        help_ = [max(.01, ASSISTS[r] * (1 + .7 * (l - 6.7))) for r, l in zip(ROLES, level)]
        for _ in range(games):
            ours, theirs = (poisson(usual * random.uniform(.5, 1.5)) for _ in range(2))
            scored = (scored + [(ours + theirs) / 2])[-20:]
            par = max(2, (sum(scored) + 5 * max(0, 5 - len(scored))) / max(5, len(scored)))
            goals, assists = [0] * 7, [0] * 7
            for _ in range(ours):
                goals[random.choices(range(7), share)[0]] += 1
                if random.random() < .75:
                    assists[random.choices(range(7), help_)[0]] += 1
            rating = [round(min(10, max(4, random.gauss(l, .5) + .6 * (g / usual - GOALS[r]))), 2) for l, g, r in zip(level, goals, ROLES)]
            here = [i for i in range(7) if random.random() < presence[i]]
            best = max((rating[i] for i in here), default=0)
            for i in here:
                xp = field_xp(ROLES[i], goals[i], assists[i], theirs, par, rating[i] == best)
                overall[i], raw = play(overall[i], rated[i], rating[i], xp)
                rated[i] += 1
                raws.append(raw)
                if rated[i] in after:
                    after[rated[i]].append(overall[i])
                if rated[i] == 25:
                    by_role[ROLES[i]].append(overall[i])
    print(f"\nUna squadra segna di solito {usual} gol")
    print("  media per ruolo dopo 25 partite:", ", ".join(f"{r} {mean(x):.1f}" for r, x in by_role.items()))
    print(f"  partite sotto -60 XP {mean(x < -60 for x in raws):.1%}, sopra +125 {mean(x > 125 for x in raws):.1%}")
    for n, x in after.items():
        x.sort()
        cut = [round(x[int(len(x) * p)]) for p in (.1, .5, .9)]
        print(f"  dopo {n:2}: 10% {cut[0]}, meta' {cut[1]}, 90% {cut[2]}, massimo {x[-1]:.0f}; da 80 in su {mean(v >= 80 for v in x):.0%}, da 90 {mean(v >= 90 for v in x):.1%}")


for usual in (3, 5, 10):
    simulate(usual)

print("\nChi rende sempre uguale, partendo da 60 (voto medio, XP medi dal campo):")
for name, rating, field in (("voto 5", 5, 0), ("voto 6", 6, 0), ("voto 6,8", 6.8, 8), ("difensore da 7,2", 7.2, 14), ("stella da 8", 8, 20),
                            ("attaccante da 8,2, 2 gol e 1 assist", 8.2, 21), ("fenomeno da 8,5", 8.5, 29)):
    overall, line, ninety = 60.0, [], None
    for i in range(150):
        overall = play(overall, i, rating, field)[0]
        line.append(overall)
        ninety = ninety or (i + 1 if overall >= 90 else None)
    print(f"  {name:37}" + "  ".join(f"{n}: {line[n - 1]:.0f}" for n in STEPS) + f"  si ferma a {line[-1]:.0f}" + (f", 90 alla {ninety}a" if ninety else ""))

print("\nStagione nuova: da dove riparte chi chiude sempre allo stesso Overall")
for end in (50, 65, 70, 80, 90, 95):
    start, line = 60, []
    for _ in range(4):
        start = round(60 + 0.5 * (end - 60) + 0.4 * (start - 60))
        line.append(start)
    print(f"  chiude a {end}: riparte da " + ", ".join(map(str, line)))
