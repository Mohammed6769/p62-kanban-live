// Who is connected, and which card each connection has open. Held in memory: one API instance.
import type { Role } from './permissions.ts';

export type Present = { userId: string; username: string; role: Role; cardId: string | null };

export function presenceList(connections: Iterable<Present>) {
  const users = new Map<string, { id: string; username: string; role: Role; cardIds: string[] }>();
  for (const c of connections) {
    const user = users.get(c.userId) ?? { id: c.userId, username: c.username, role: c.role, cardIds: [] };
    if (c.cardId && !user.cardIds.includes(c.cardId)) user.cardIds.push(c.cardId);
    user.cardIds.sort();
    users.set(c.userId, user);
  }
  return [...users.values()].sort((a, b) => a.username.localeCompare(b.username));
}
