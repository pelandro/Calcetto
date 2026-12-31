import { describe, expect, it } from 'vitest';
import { matchStory, nemesisOf, teamTotals, type Game } from '@/domain/story';

const name = (id: string) => ({ a: 'Anna', b: 'Beppe', c: 'Carla', d: 'Dino', e: 'Elio' })[id] ?? id;
/** "ab-cd": a e b contro c e d; i gol per giocatore a parte. */
const game = (i: number, teams: string, score: [number, number], goals: Record<string, number> = {}, assists: Record<string, number> = {}): Game => {
  const [x, y] = teams.split('-');
  const side = (s: string, team: 'A' | 'B') => [...s].map((id) => ({ id, team, goals: goals[id] ?? 0, assists: assists[id] ?? 0 }));
  return { id: `m${i}`, starts_at: `2026-01-${String(i).padStart(2, '0')}T20:00:00Z`, internal: true, score_a: score[0], score_b: score[1], players: [...side(x, 'A'), ...side(y, 'B')] };
};

describe('racconto della partita', () => {
  it('tripletta, serie e vittorie di fila, ognuno in una frase sola', () => {
    const games = [1, 2, 3].map((i) => game(i, 'ab-cd', [3, 1], { a: i === 3 ? 3 : 1, b: 1 }));
    expect(matchStory(games, 'm3', name)).toEqual(['Tripletta di Anna.', 'Beppe: a segno da 3 partite di fila.']);
  });
  it('dopo tante senza vincere lo dice, e non prende in giro chi perde', () => {
    const games = [game(1, 'ab-cd', [0, 2]), game(2, 'ab-cd', [1, 2]), game(3, 'ab-cd', [2, 3]), game(4, 'ab-cd', [5, 4])];
    const lines = matchStory(games, 'm4', name);
    expect(lines).toContain('Anna e Beppe tornano a vincere dopo 3 partite.');
  });
  it('record di gol ed esordio solo con un po\' di storia alle spalle', () => {
    expect(matchStory([game(1, 'ab-cd', [9, 9])], 'm1', name)).toEqual(['Pari e patta: 9-9.']);
    const games = [game(1, 'ab-cd', [2, 1]), game(2, 'ab-cd', [1, 2]), game(3, 'ab-cd', [2, 2]), game(4, 'abe-cd', [8, 7])];
    expect(matchStory(games, 'm4', name)).toEqual(expect.arrayContaining(['Mai così tanti gol: 15 in una partita.', 'Esordio per Elio.']));
  });
  it('una partita che non c\'e\' non ha racconto', () => expect(matchStory([], 'x', name)).toEqual([]));
});

describe('bestia nera', () => {
  it('serve piu\' di una sconfitta su due, in almeno tre partite da avversari', () => {
    const games = [game(1, 'ac-bd', [0, 1]), game(2, 'ad-bc', [0, 1]), game(3, 'ac-bd', [2, 1])];
    expect(nemesisOf(games, 'a')).toEqual({ rival: 'b', losses: 2, played: 3 });
    expect(nemesisOf(games.slice(0, 2), 'a')).toBeNull();
    expect(nemesisOf(games, 'b')).toBeNull();
  });
});

describe('numeri di squadra', () => {
  it('le partite fra di noi contano: gol di tutte e due e vittorie per colore', () => {
    expect(teamTotals([{ internal: true, score_a: 5, score_b: 3 }, { internal: true, score_a: 1, score_b: 1 }, { score_a: 4, score_b: 2 }, { score_a: null, score_b: null }]))
      .toEqual({ played: 3, outside: 1, wins: 1, draws: 1, winsA: 1, winsB: 0, goals: 14 });
  });
});
