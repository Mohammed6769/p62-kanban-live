import type { User } from './types.ts';

type Mention = { start: number; query: string };

export const suggestions = <T extends Pick<User, 'username' | 'role'>>(users: T[], query: string): T[] =>
  users.filter((u) => u.role !== 'guest' && u.username.toLowerCase().startsWith(query.toLowerCase()));

export function mentionAt(text: string, caret: number): Mention | null {
  const found = /(?<![A-Za-z0-9_.@-])@([A-Za-z0-9_.-]*)$/.exec(text.slice(0, caret));
  return found && { start: found.index, query: found[1]! };
}

export function insertMention(text: string, { start, query }: Mention, username: string) {
  const inserted = `${text.slice(0, start)}@${username} `;
  return { text: inserted + text.slice(start + query.length + 1), caret: inserted.length };
}
