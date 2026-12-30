import type { State } from './api';

export const LOOK: Record<State, { title: string; bg: `#${string}` }> = {
  on: { title: 'Training gaat door', bg: '#14713D' },
  off: { title: 'Geen training', bg: '#B3261E' },
  doubt: { title: 'Nog onzeker', bg: '#8F4E00' },
  unknown: { title: 'Status onbekend', bg: '#4A5560' },
};
