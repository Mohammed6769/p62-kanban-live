import type { BoardEvent, Card, Column, Snapshot } from './types.ts';
import { byPosition } from './order.ts';

export type BoardState = {
  lastSeq: number;
  columns: Column[];
  cards: Record<string, Card>;
  gone: Record<string, number>;
  touched: Record<string, number>;
};

export const fromSnapshot = ({ board, columns, cards }: Snapshot): BoardState => ({
  lastSeq: board.lastSeq,
  columns: [...columns].sort(byPosition),
  cards: Object.fromEntries(cards.map((card) => [card.id, card])),
  gone: {},
  touched: {},
});

export function applyCard(state: BoardState, card: Card): BoardState {
  const known = state.cards[card.id]?.version ?? state.gone[card.id];
  if (known !== undefined && card.version < known) return state;
  const { [card.id]: _card, ...cards } = state.cards;
  const { [card.id]: _gone, ...gone } = state.gone;
  return card.archivedAt
    ? { ...state, cards, gone: { ...gone, [card.id]: card.version } }
    : { ...state, gone, cards: { ...cards, [card.id]: card } };
}

function removeCard(state: BoardState, cardId: string): BoardState {
  const { [cardId]: _, ...cards } = state.cards;
  return { ...state, cards, gone: { ...state.gone, [cardId]: Infinity } };
}

function applyColumn(state: BoardState, column: Column): BoardState {
  return { ...state, columns: [...state.columns.filter((c) => c.id !== column.id), column].sort(byPosition) };
}

export function applyEvent(state: BoardState, event: BoardEvent): BoardState {
  if (event.seq <= state.lastSeq) return state;
  let next: BoardState = {
    ...state,
    lastSeq: event.seq,
    touched: event.cardId ? { ...state.touched, [event.cardId]: event.seq } : state.touched,
  };
  if (event.type === 'card.deleted') next = removeCard(next, event.cardId!);
  else if (event.type.startsWith('card.')) next = applyCard(next, event.data.card);
  else if (event.type.startsWith('column.')) next = applyColumn(next, event.data.column);
  return next;
}
