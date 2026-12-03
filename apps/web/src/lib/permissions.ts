import type { Card, Column, Permission, Role, User } from './types.ts';

export type Actor = Role | User;

const roleOf = (actor: Actor): Role => (typeof actor === 'string' ? actor : actor.role);
const isCustom = (actor: Actor) => typeof actor !== 'string' && !!actor.customRole;
const has = (actor: Actor, permission: Permission): boolean => {
  if (typeof actor !== 'string' && actor.permissions) return actor.permissions[permission];
  const role = roleOf(actor);
  return role === 'coordinator' || (role === 'member' && permission !== 'can_manage_columns');
};
const isCoordinator = (actor: Actor) => roleOf(actor) === 'coordinator';
const elevated = (actor: Actor, permission: Permission) => isCoordinator(actor) || (isCustom(actor) && has(actor, permission));

export const canWrite = (actor: Actor) => roleOf(actor) !== 'guest';
export const canManageColumns = (actor: Actor) => elevated(actor, 'can_manage_columns');
export const canDelete = (actor: Actor) => elevated(actor, 'can_delete_or_archive_cards');
export const canRestore = canDelete;
export const canArchive = (actor: Actor) => canWrite(actor) && has(actor, 'can_delete_or_archive_cards');

export const isDelivered = (columnId: string, columns: Column[]) =>
  columns.find((c) => c.id === columnId)?.kind === 'delivered';

const reachable = (actor: Actor, card: Card, columns: Column[], permission: Permission) =>
  canWrite(actor) && has(actor, permission) && !card.archivedAt && (isCoordinator(actor) || !isDelivered(card.columnId, columns));

export const canEdit = (actor: Actor, card: Card, columns: Column[]) => reachable(actor, card, columns, 'can_edit_cards');
export const canMove = (actor: Actor, card: Card, columns: Column[]) => reachable(actor, card, columns, 'can_move_cards');

export const canComment = (actor: Actor, card: Card) => canWrite(actor) && has(actor, 'can_comment') && !card.archivedAt;

export const canCreateIn = (actor: Actor, column: Column) =>
  canWrite(actor) && has(actor, 'can_create_cards') && column.kind !== 'delivered';

export const moveTargets = (actor: Actor, card: Card, columns: Column[]) =>
  (canMove(actor, card, columns)
    ? columns.filter((c) => c.id !== card.columnId && (isCoordinator(actor) || c.kind !== 'delivered'))
    : []);

export const needsMoveConfirm = (card: Card, toColumnId: string, columns: Column[]) =>
  isDelivered(card.columnId, columns) && !isDelivered(toColumnId, columns);

export const invitableRoles = (actor: Actor): Role[] =>
  (isCoordinator(actor) ? ['coordinator', 'member', 'guest'] : canWrite(actor) && has(actor, 'can_invite') ? ['member', 'guest'] : []);

export const canManageLabels = (actor: Actor) => canWrite(actor) && has(actor, 'can_manage_labels');
export const canDeleteLabel = (actor: Actor) => elevated(actor, 'can_manage_labels');

export const restoreColumn = (columns: Column[]) =>
  columns.find((c) => c.kind === 'ready') ?? columns.find((c) => c.kind !== 'delivered');
