import type pg from 'pg';
import { z } from 'zod';
import { AppError } from './errors.ts';
import { LABEL_COLORS } from './labels.ts';
import { PERMISSIONS, requireCoordinator, requirePermission, type Permissions, type User } from './permissions.ts';
import { id, name, parse } from './validate.ts';

export type WorkspaceRole = { id: string; name: string; color: string; permissions: Permissions; memberCount: number };

const SELECT = `SELECT r.id, r.name, r.color, r.permissions,
  (SELECT count(*)::int FROM members m WHERE m.custom_role_id = r.id) AS "memberCount" FROM workspace_roles r`;
const missing = () => new AppError('not_found', 'This role is not available.');
const color = z.enum(LABEL_COLORS);
const roleName = name(50);
const permissions = z.strictObject(Object.fromEntries(PERMISSIONS.map((p) => [p, z.boolean()])) as Record<(typeof PERMISSIONS)[number], z.ZodBoolean>);

function normalize(row: any): WorkspaceRole {
  return { ...row, permissions: Object.fromEntries(PERMISSIONS.map((p) => [p, row.permissions[p] === true])) };
}

async function unique<T>(query: Promise<T>): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new AppError('invalid', 'A role with this name already exists.');
    throw error;
  }
}

export async function assignableRoles(pool: pg.Pool, user: User) {
  requirePermission(user, 'can_invite', 'Your role cannot see roles.');
  const { rows } = await pool.query('SELECT id, name, color FROM workspace_roles WHERE board_id = $1 ORDER BY created_at, id', [user.boardId]);
  return { roles: rows };
}

export async function listRoles(pool: pg.Pool, user: User) {
  requireCoordinator(user);
  const { rows } = await pool.query(`${SELECT} WHERE r.board_id = $1 ORDER BY r.created_at, r.id`, [user.boardId]);
  return { roles: rows.map(normalize) };
}

const createSchema = z.object({ name: roleName, color, permissions });

export async function createRole(pool: pg.Pool, user: User, body: unknown) {
  requireCoordinator(user);
  const input = parse(createSchema, body);
  const { rows } = await unique(pool.query(
    `INSERT INTO workspace_roles (board_id, name, color, permissions) VALUES ($1, $2, $3, $4) RETURNING id`,
    [user.boardId, input.name, input.color, input.permissions]));
  return { role: normalize((await pool.query(`${SELECT} WHERE r.id = $1`, [rows[0].id])).rows[0]) };
}

const updateSchema = z.object({ roleId: id, name: roleName.optional(), color: color.optional(), permissions: permissions.optional() })
  .refine((c) => c.name !== undefined || c.color !== undefined || c.permissions !== undefined, 'nothing to change');

export async function updateRole(pool: pg.Pool, user: User, body: unknown) {
  requireCoordinator(user);
  const input = parse(updateSchema, body);
  const { rowCount } = await unique(pool.query(
    `UPDATE workspace_roles SET name = coalesce($2, name), color = coalesce($3, color), permissions = coalesce($4, permissions)
     WHERE id = $1 AND board_id = $5`,
    [input.roleId, input.name ?? null, input.color ?? null, input.permissions ?? null, user.boardId]));
  if (!rowCount) throw missing();
  return { role: normalize((await pool.query(`${SELECT} WHERE r.id = $1`, [input.roleId])).rows[0]) };
}

export async function deleteRole(pool: pg.Pool, user: User, body: unknown) {
  requireCoordinator(user);
  const input = parse(z.object({ roleId: id }), body);
  const { rowCount } = await pool.query('DELETE FROM workspace_roles WHERE id = $1 AND board_id = $2', [input.roleId, user.boardId]);
  if (!rowCount) throw missing();
  return { roleId: input.roleId };
}
