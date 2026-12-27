import type { Role } from './types';

export const ROLES: Role[] = ['POR', 'DIF', 'CEN', 'ATT', 'JOL'];

export const ROLE_NAME: Record<Role, string> = {
  POR: 'Portiere',
  DIF: 'Difensore',
  CEN: 'Centrocampista',
  ATT: 'Attaccante',
  JOL: 'Jolly',
};

/** Ordine in campo, dalla porta in avanti. */
export const roleOrder = (r: Role) => ROLES.indexOf(r);
