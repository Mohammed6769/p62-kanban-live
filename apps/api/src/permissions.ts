// Role rules (D-003, BOARD.md). Every HTTP route and WebSocket message goes through these.
import { AppError } from './errors.ts';

export type Role = 'coordinator' | 'member' | 'guest';
export type User = { id: string; username: string; email: string | null; role: Role };

export function requireWriter(user: User): void {
  if (user.role === 'guest') throw new AppError('forbidden', 'Guests have read-only access.');
}

export function requireCoordinator(user: User, message = 'Only the Coordinator can do this.'): void {
  if (user.role !== 'coordinator') throw new AppError('forbidden', message);
}

/** Editing, moving and archiving a delivered card is Coordinator-only; commenting is not. */
export function requireCardAccess(user: User, columnKind: string | null): void {
  requireWriter(user);
  if (columnKind === 'delivered') requireCoordinator(user, 'Only the Coordinator can change delivered cards.');
}
