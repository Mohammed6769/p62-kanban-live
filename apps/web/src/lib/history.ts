import type { BoardEvent, Column, Label, User } from './types.ts';

export const FIELD_NAMES: Record<string, string> = {
  title: 'Title', description: 'Description', assigneeId: 'Assignee', dueDate: 'Due date', labels: 'Labels',
};

type Context = { columns: Column[]; users: Pick<User, 'id' | 'username'>[] };

/** Labels are ids on a card and names in history; a name is shown as it is. */
export function formatValue(field: string, value: unknown, users: Context['users'], labels: Label[] = []): string {
  if (value === null || value === '' || (Array.isArray(value) && !value.length)) return 'none';
  if (field === 'assigneeId') return users.find((u) => u.id === value)?.username ?? 'unknown user';
  return Array.isArray(value) ? value.map((v) => labels.find((l) => l.id === v)?.name ?? v).join(', ') : String(value);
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
      const toName = event.data.toColumnName ?? columnName(to);
      return to === event.data.fromColumnId
        ? `reordered the card in ${toName}`
        : `moved the card from ${event.data.fromColumnName ?? columnName(event.data.fromColumnId)} to ${toName}`;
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
