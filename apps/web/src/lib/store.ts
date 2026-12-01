import type { BoardEvent, Card, Column, Label, Snapshot } from './types.ts';
import { byPosition } from './order.ts';

export type BoardState = {
  lastSeq: number;
  columns: Column[];
  /** in the order they were created */
  labels: Label[];
  cards: Record<string, Card>;
  gone: Record<string, number>;
  touched: Record<string, number>;
};

export const fromSnapshot = ({ board, columns, cards, labels }: Snapshot): BoardState => ({
  labels,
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

function applyLabel(state: BoardState, label: Label): BoardState {
  const known = state.labels.some((l) => l.id === label.id);
  return { ...state, labels: known ? state.labels.map((l) => (l.id === label.id ? label : l)) : [...state.labels, label] };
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
  else if (event.type === 'column.deleted') next = { ...next, columns: next.columns.filter((c) => c.id !== event.data.columnId) };
  else if (event.type.startsWith('column.')) next = applyColumn(next, event.data.column);
  else if (event.type === 'label.deleted') next = { ...next, labels: next.labels.filter((l) => l.id !== event.data.labelId) };
  else if (event.type.startsWith('label.')) next = applyLabel(next, event.data.label);
  return next;
}
