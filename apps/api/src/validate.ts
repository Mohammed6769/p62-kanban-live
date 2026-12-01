import { z } from 'zod';
import { AppError } from './errors.ts';

export const id = z.guid();
export const version = z.int().positive();
/** PostgreSQL text cannot hold NUL. */
export const text = (max: number) => z.string().max(max).refine((s) => !s.includes('\0'), 'invalid character');
export const name = (max: number) => text(max).trim().min(1);
export const role = z.enum(['coordinator', 'member', 'guest']);

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  throw new AppError('invalid', `${issue.path.join('.') || 'message'}: ${issue.message}`);
}
