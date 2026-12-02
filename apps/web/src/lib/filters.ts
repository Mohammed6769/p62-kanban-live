import type { Card, Column, Label } from './types.ts';

export type Filters = { mine: boolean; overdue: boolean; labels: string[] };
export const noFilters: Filters = { mine: false, overdue: false, labels: [] };

export const activeFilters = (filters: Filters, labels: Label[]): Filters =>
  ({ ...filters, labels: filters.labels.filter((id) => labels.some((l) => l.id === id)) });

const ZONE = 'Europe/Bucharest';
const HOUR = 3_600_000;
const wallClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function endOfDay(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(year, month - 1, day + 1);
  const part = Object.fromEntries(wallClock.formatToParts(guess).map((p) => [p.type, Number(p.value)]));
  const offset = Date.UTC(part.year!, part.month! - 1, part.day, part.hour, part.minute, part.second) - guess;
  return guess - offset;
}

export const isFinished = (columnId: string, columns: Column[]) => {
  const kind = columns.find((c) => c.id === columnId)?.kind;
  return kind === 'delivered' || kind === 'done';
};

export const isOverdue = (card: Card, columns: Column[], now: Date) =>
  !!card.dueDate && !isFinished(card.columnId, columns) && now.getTime() >= endOfDay(card.dueDate);

export function isDueSoon(card: Card, now: Date): boolean {
  if (!card.dueDate) return false;
  const left = endOfDay(card.dueDate) - now.getTime();
  return left > 0 && left <= 48 * HOUR;
}

export function matches(card: Card, filters: Filters, context: { userId: string; columns: Column[]; now: Date }): boolean {
  return (!filters.mine || card.assigneeId === context.userId)
    && (!filters.overdue || isOverdue(card, context.columns, context.now))
    && (!filters.labels.length || filters.labels.some((label) => card.labels.includes(label)));
}
