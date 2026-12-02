import { isOverdue } from './filters.ts';
import { isDelivered } from './permissions.ts';
import type { Card, Column } from './types.ts';

export function checklistOf(description: string): { done: number; total: number } | null {
  const done = (description.match(/^\s*☑/gm) ?? []).length;
  const total = done + (description.match(/^\s*☐/gm) ?? []).length;
  return total ? { done, total } : null;
}

export function minimumPrice(description: string): number | null {
  const found = /minimum price\s*:?\s*(\d[\d .,]*\d|\d)/i.exec(description);
  if (!found) return null;
  const value = Number(found[1]!.replace(/[ .,]/g, ''));
  return Number.isFinite(value) ? value : null;
}

export const formatEur = (value: number) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, currencyDisplay: 'symbol' })
    .format(value).replace(/^€(.*)$/, '$1 €').replace(/,/g, ' ');

export function summarize(cards: Card[], columns: Column[], now: Date) {
  const active = cards.filter((c) => !c.archivedAt && !isDelivered(c.columnId, columns));
  const prices = active.map((c) => minimumPrice(c.description)).filter((p): p is number => p !== null);
  return {
    active: active.length,
    ready: active.filter((c) => columns.find((col) => col.id === c.columnId)?.kind === 'ready').length,
    overdue: active.filter((c) => isOverdue(c, columns, now)).length,
    value: prices.reduce((a, b) => a + b, 0),
    priced: prices.length,
  };
}
