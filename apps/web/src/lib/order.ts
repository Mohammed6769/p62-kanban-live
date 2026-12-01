import { generateKeyBetween } from 'fractional-indexing';
import type { Card, Column } from './types.ts';

export const byPosition = (a: { position: string }, b: { position: string }) =>
  (a.position < b.position ? -1 : a.position > b.position ? 1 : 0);

export const cardsIn = (cards: Card[], columnId: string) => cards.filter((c) => c.columnId === columnId).sort(byPosition);

export function dropAnchor(visibleIds: string[], movedId: string, index: number): string | null {
  return visibleIds.filter((id) => id !== movedId)[index - 1] ?? null;
}

export function stepAnchor(ids: string[], cardId: string, step: 'up' | 'down'): { afterCardId: string | null } | null {
  const at = ids.indexOf(cardId);
  if (at < 0 || (step === 'up' ? at === 0 : at === ids.length - 1)) return null;
  return { afterCardId: step === 'up' ? ids[at - 2] ?? null : ids[at + 1]! };
}

export function columnAnchor(columns: Column[], columnId: string, step: 'left' | 'right'): { afterColumnId: string | null } | null {
  const found = stepAnchor(columns.map((c) => c.id), columnId, step === 'left' ? 'up' : 'down');
  return found && { afterColumnId: found.afterCardId };
}

export function optimisticPosition(columnCards: Card[], movedId: string, afterCardId: string | null): string {
  const others = columnCards.filter((c) => c.id !== movedId).sort(byPosition);
  const at = others.findIndex((c) => c.id === afterCardId);
  return generateKeyBetween(others[at]?.position ?? null, others[at + 1]?.position ?? null);
}
