import { AppError } from './errors.ts';

export type Role = 'coordinator' | 'member' | 'guest';

export const PERMISSIONS = [
  'can_create_cards', 'can_move_cards', 'can_edit_cards', 'can_delete_or_archive_cards',
  'can_manage_labels', 'can_manage_columns', 'can_comment', 'can_invite',
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Permissions = Record<Permission, boolean>;
export type CustomRole = { id: string; name: string; color: string };
export type Account = Omit<User, 'boardId'> & { boardId: string | null };
export type User = {
  id: string; username: string; displayName: string; email: string | null; avatarUrl: string | null; role: Role; boardId: string;
  permissions: Permissions; customRole: CustomRole | null; siteAdmin: boolean;
};

const flags = (allowed: (permission: Permission) => boolean) =>
  Object.fromEntries(PERMISSIONS.map((p) => [p, allowed(p)])) as Permissions;

const BUILT_IN: Record<Role, Permissions> = {
  coordinator: flags(() => true),
  member: flags((p) => p !== 'can_manage_columns'),
  guest: flags(() => false),
};

/** The permissions of a built-in role, or of a custom role (stored on top of a Member). Unknown flags count as off. */
export const permissionsFor = (role: Role, stored?: Partial<Permissions> | null): Permissions =>
  stored ? flags((p) => stored[p] === true) : BUILT_IN[role];

export const roleFields = (role: Role) => ({ role, permissions: permissionsFor(role), customRole: null, siteAdmin: false });

export function requireWriter(user: User): void {
  if (user.role === 'guest') throw new AppError('forbidden', 'Guests have read-only access.');
}

export function requireCoordinator(user: User, message = 'Only the Coordinator can do this.'): void {
  if (user.role !== 'coordinator') throw new AppError('forbidden', message);
}

export function requirePermission(user: User, permission: Permission, message = 'Your role does not allow this.'): void {
  requireWriter(user);
  if (!user.permissions[permission]) throw new AppError('forbidden', message);
}

/** Actions a built-in Member never had (delete, restore, columns): the Coordinator, or a custom role granted the permission. */
export function requireElevated(user: User, permission: Permission, message = 'Only the Coordinator can do this.'): void {
  if (user.role === 'coordinator' || (user.customRole && user.permissions[permission])) return;
  throw new AppError('forbidden', message);
}

/** Editing, moving and archiving a delivered card is Coordinator-only; commenting is not. */
export function requireCardAccess(user: User, permission: Permission, columnKind: string | null): void {
  requirePermission(user, permission);
  if (columnKind === 'delivered') requireCoordinator(user, 'Only the Coordinator can change delivered cards.');
}
