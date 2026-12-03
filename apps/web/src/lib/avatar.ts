import { LABEL_COLORS, type LabelColor } from './types.ts';

export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const AVATAR_MAX_BYTES = 1_000_000;

export function initialsOf(name: string): string {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => Array.from(word)[0]).join('');
  return (letters || '?').toUpperCase();
}

const COLORS: LabelColor[] = LABEL_COLORS.filter((color) => color !== 'gray');

export function avatarColor(name: string): LabelColor {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length]!;
}

export function checkAvatar(file: { type: string; size: number }): string | null {
  if (!AVATAR_TYPES.includes(file.type)) return 'Choose a PNG, JPEG or WebP image.';
  if (file.size > AVATAR_MAX_BYTES) return 'The picture must be 1 MB or smaller.';
  return null;
}
