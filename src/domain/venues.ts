import type { Match } from './types';

/** I campi gia' usati, dal piu' recente. */
export const venuesOf = (matches: Pick<Match, 'venue' | 'address'>[]) => [...new Map([...matches].reverse().map((m) => [m.venue, { venue: m.venue, address: m.address ?? '' }])).values()].reverse();
