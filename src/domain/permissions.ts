import type { Match, MemberRole, VoteVisibility } from './types';

/** Dal ruolo che puo' piu' cose a quello che ne puo' meno. */
export const MEMBER_ROLES: { role: MemberRole; label: string; can: string }[] = [
  { role: 'admin', label: 'Admin', can: 'Fa tutto: decide ruoli e regole, vede i voti, può eliminare la lega.' },
  { role: 'vice', label: 'Vice admin', can: 'Gestisce giocatori, partite, stagioni e votazioni. Non cambia ruoli e regole e non vede i voti riservati.' },
  { role: 'organizer', label: 'Organizzatore', can: 'Crea partite, fa la formazione e registra i risultati.' },
  { role: 'member', label: 'Giocatore', can: 'Risponde alle convocazioni e vota.' },
];
export const ROLE_LABEL = Object.fromEntries(MEMBER_ROLES.map((r) => [r.role, r.label])) as Record<MemberRole, string>;

export const permissionsOf = (role: MemberRole) => ({
  /** Ruoli, regole, lettura dei voti, eliminazione della lega. */
  isAdmin: role === 'admin',
  /** Anche il vice: giocatori, inviti, stagioni, votazioni. */
  canGovern: role === 'admin' || role === 'vice',
  /** Anche chi organizza: partite, squadre, risultati, quote, ospiti. */
  canManage: role !== 'member',
});

/** Un vice non tocca chi amministra ne' gli altri vice. */
export const canEditMember = (mine: MemberRole, m: { role: MemberRole; is_guest: boolean }) =>
  m.is_guest ? mine !== 'member' : mine === 'admin' || (mine === 'vice' && (m.role === 'organizer' || m.role === 'member'));

/** La regola fissata quando si e' aperta la votazione. Se il telefono ha ancora dati di una versione vecchia, vale il segreto. */
export const visibilityOf = (m: Pick<Match, 'vote_visibility'>): VoteVisibility => m.vote_visibility ?? 'secret';

export const canSeeVotes = (m: Pick<Match, 'vote_visibility' | 'status'>, isAdmin: boolean) =>
  m.status === 'closed' && (visibilityOf(m) === 'everyone' || (visibilityOf(m) === 'admins' && isAdmin));

/** Cosa si dice a chi sta per votare. Il database rispetta questa promessa scheda per scheda. */
export const VOTE_PROMISE: Record<VoteVisibility, string> = {
  secret: 'Nessuno vedrà chi ha dato quale voto.',
  admins: 'Voti riservati: solo gli admin vedono chi li ha dati.',
  everyone: 'Voti palesi: a pagelle uscite tutti vedono chi li ha dati.',
};
