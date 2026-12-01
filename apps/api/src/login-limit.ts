import { AppError } from './errors.ts';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;

/** In-memory count of failed sign-ins per IP and username pair. A restart clears it. */
export function createLoginLimit(now: () => number = Date.now) {
  /** Insertion order is window start order, so expired entries are always at the front. */
  const attempts = new Map<string, { count: number; until: number }>();

  return {
    /** Counts the attempt before the password is checked, so parallel guesses cannot pass the limit. */
    take(ip: string, login: string): { succeeded(): void } {
      const time = now();
      for (const [key, entry] of attempts) {
        if (entry.until > time) break;
        attempts.delete(key);
      }
      const key = JSON.stringify([ip, login.toLowerCase()]);
      const entry = attempts.get(key) ?? { count: 0, until: time + WINDOW_MS };
      if (entry.count >= MAX_FAILURES) throw new AppError('rate_limited', 'Too many failed sign-ins. Try again later.');
      entry.count++;
      attempts.set(key, entry);
      return { succeeded: () => void attempts.delete(key) };
    },
  };
}

export type LoginLimit = ReturnType<typeof createLoginLimit>;
