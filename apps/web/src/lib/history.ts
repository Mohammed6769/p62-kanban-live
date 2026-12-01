import type { BoardEvent, Column, User } from './types.ts';

export const FIELD_NAMES: Record<string, string> = {
  title: 'Title', description: 'Description', assigneeId: 'Assignee', dueDate: 'Due date', labels: 'Labels',
};

type Context = { columns: Column[]; users: Pick<User, 'id' | 'username'>[] };

export function formatValue(field: string, value: unknown, users: Context['users']): string {
  if (value === null || value === '' || (Array.isArray(value) && !value.length)) return 'none';
  if (field === 'assigneeId') return users.find((u) => u.id === value)?.username ?? 'unknown user';
  return Array.isArray(value) ? value.join(', ') : String(value);
}

export function describeEvent(event: BoardEvent, { columns, users }: Context): string {
  const columnName = (id: string) => columns.find((c) => c.id === id)?.name ?? 'another column';
  switch (event.type) {
    case 'card.created': return 'created the card';
    case 'card.archived': return 'archived the card';
    case 'card.restored': return 'restored the card';
    case 'card.deleted': return 'deleted the card';
    case 'comment.added': return 'added a comment';
    case 'card.moved': {
      const to = event.data.card.columnId;
      return to === event.data.fromColumnId
        ? `reordered the card in ${columnName(to)}`
        : `moved the card from ${columnName(event.data.fromColumnId)} to ${columnName(to)}`;
    }
    case 'card.updated': {
      const changes = Object.entries(event.data.changes as Record<string, { from: unknown; to: unknown }>);
      if (!changes.length) return 'saved the card without changes';
      return `changed ${changes.map(([field, { from, to }]) =>
        `${FIELD_NAMES[field] ?? field}: ${formatValue(field, from, users)} → ${formatValue(field, to, users)}`).join('; ')}`;
    }
    default: return 'changed the card';
  }
}
