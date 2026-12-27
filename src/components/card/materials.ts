import type { CardKind } from '@/domain/cards';

export interface Material {
  /** gradiente del fondo, dall'alto in basso */
  top: string;
  bottom: string;
  /** scritte principali e secondarie */
  ink: string;
  inkDim: string;
  /** linee del campo */
  chalk: string;
  /** maglia mostrata quando manca la foto */
  shirt: string;
  shirtInk: string;
  /** trama e granelli */
  grain: string;
}

export const MATERIALS: Record<CardKind, Material> = {
  lavagna: { top: '#27403F', bottom: '#172B2C', ink: '#F0F3E6', inkDim: '#A9BDB3', chalk: '#DDE7D6', shirt: '#3A5654', shirtInk: '#F0F3E6', grain: '#DDE7D6' },
  cemento: { top: '#A6ABA6', bottom: '#7D847F', ink: '#141B19', inkDim: '#27302D', chalk: '#F3F4EE', shirt: '#4C5552', shirtInk: '#F3F4EE', grain: '#2B312E' },
  terra: { top: '#C4623A', bottom: '#86361B', ink: '#FFF3E4', inkDim: '#FFDCC2', chalk: '#FFEBD6', shirt: '#5E210E', shirtInk: '#FFEBD6', grain: '#4A1A0A' },
  sintetico: { top: '#17917A', bottom: '#075A52', ink: '#F2FFF6', inkDim: '#C2EBDD', chalk: '#F2FFF6', shirt: '#043F3B', shirtInk: '#F2FFF6', grain: '#022B28' },
  erba: { top: '#5FA531', bottom: '#2A6A1C', ink: '#FBFFE9', inkDim: '#E3F3C4', chalk: '#FFFFFF', shirt: '#184A12', shirtInk: '#FBFFE9', grain: '#123A0C' },
  stadio: { top: '#2A3F9E', bottom: '#0D1440', ink: '#FFF6D8', inkDim: '#C6CDF5', chalk: '#FFE59A', shirt: '#FFE59A', shirtInk: '#131B4F', grain: '#FFF6D8' },
  mvp: { top: '#E9FB5C', bottom: '#BFDB1C', ink: '#16240A', inkDim: '#35470F', chalk: '#16240A', shirt: '#16240A', shirtInk: '#E4F74F', grain: '#7F960B' },
  traguardo: { top: '#3FA3EC', bottom: '#1559AE', ink: '#FFFFFF', inkDim: '#D8ECFF', chalk: '#FFFFFF', shirt: '#0C3A78', shirtInk: '#FFFFFF', grain: '#0C3A78' },
  capolista: { top: '#FBFCF5', bottom: '#DDE6D6', ink: '#0B2F2A', inkDim: '#3D5B53', chalk: '#1E7A5C', shirt: '#1E7A5C', shirtInk: '#FBFCF5', grain: '#1E7A5C' },
  stagione: { top: '#8E1B45', bottom: '#430A25', ink: '#FFEFD2', inkDim: '#F0C9B4', chalk: '#F0C374', shirt: '#F0C374', shirtInk: '#430A25', grain: '#F0C374' },
};
