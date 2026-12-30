import type { State } from './api';

type Hex = `#${string}`;
/** bg fills the card in the app. text and lamp are for the widget: lamp 0 is red, 1 orange, 2 green, null is all off. */
export const LOOK: Record<State, { title: string; bg: Hex; text: Hex; lamp: 0 | 1 | 2 | null }> = {
  on: { title: 'Training gaat door', bg: '#14713D', text: '#14803A', lamp: 2 },
  off: { title: 'Geen training', bg: '#B3261E', text: '#C62828', lamp: 0 },
  doubt: { title: 'Nog onzeker', bg: '#8F4E00', text: '#9A4A00', lamp: 1 },
  unknown: { title: 'Status onbekend', bg: '#4A5560', text: '#4A5560', lamp: null },
};
