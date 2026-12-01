import type { BoardEvent, Card, Column, Label } from '../src/lib/types.ts';

export const columns: Column[] = [
  { id: 'check', name: 'De verificat / Achiziție', kind: null, position: 'a0' },
  { id: 'prep', name: 'În pregătire / Service & Acte', kind: null, position: 'a1' },
  { id: 'ready', name: 'Gata de vânzare', kind: 'ready', position: 'a2' },
  { id: 'reserved', name: 'Rezervat / Negociere', kind: 'reserved', position: 'a3' },
  { id: 'sold', name: 'Vândut & Livrat', kind: 'delivered', position: 'a4' },
];

export const labels: Label[] = [
  { id: 'urgent', name: 'Urgent', color: 'red' },
  { id: 'export', name: 'Export', color: 'green' },
];

export const card = (over: Partial<Card> = {}): Card => ({
  id: 'c1', columnId: 'check', title: 'Volvo FH 2020 VIN1', description: '', assigneeId: null, dueDate: null,
  labels: [], position: 'a0', version: 1, archivedAt: null, deliveredAt: null, ...over,
});

export const event = (seq: number, type: string, data: unknown, cardId: string | null = 'c1'): BoardEvent =>
  ({ seq, type, cardId, actor: { id: 'u1', username: 'ana' }, at: '2026-12-01T10:00:00.000Z', data });

export function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}
