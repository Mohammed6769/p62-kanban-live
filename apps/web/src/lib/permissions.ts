import type { Card, Column, Role } from './types.ts';

export const canWrite = (role: Role) => role !== 'guest';
const isCoordinator = (role: Role) => role === 'coordinator';
export const canManageColumns = isCoordinator;
export const canDelete = isCoordinator;
export const canRestore = isCoordinator;

export const isDelivered = (columnId: string, columns: Column[]) =>
  columns.find((c) => c.id === columnId)?.kind === 'delivered';

export const canEdit = (role: Role, card: Card, columns: Column[]) =>
  canWrite(role) && !card.archivedAt && (isCoordinator(role) || !isDelivered(card.columnId, columns));

export const canComment = (role: Role, card: Card) => canWrite(role) && !card.archivedAt;

export const canCreateIn = (role: Role, column: Column) => canWrite(role) && column.kind !== 'delivered';

export const moveTargets = (role: Role, card: Card, columns: Column[]) =>
  (canEdit(role, card, columns)
    ? columns.filter((c) => c.id !== card.columnId && (isCoordinator(role) || c.kind !== 'delivered'))
    : []);

export const needsMoveConfirm = (card: Card, toColumnId: string, columns: Column[]) =>
  isDelivered(card.columnId, columns) && !isDelivered(toColumnId, columns);

export const invitableRoles = (role: Role): Role[] =>
  (role === 'coordinator' ? ['coordinator', 'member', 'guest'] : role === 'member' ? ['member', 'guest'] : []);

export const canManageLabels = canWrite;
export const canDeleteLabel = isCoordinator;

export const restoreColumn = (columns: Column[]) =>
  columns.find((c) => c.kind === 'ready') ?? columns.find((c) => c.kind !== 'delivered');
