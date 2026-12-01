import type { Notification } from './types.ts';

/** Each call starts a request; its check says whether no newer one has started since. */
export function createLatest() {
  let latest = 0;
  return () => {
    const mine = ++latest;
    return () => mine === latest;
  };
}

/** Runs one task at a time. Calls made during a run start one more run after it. */
export function coalesce(task: () => Promise<void>) {
  let running = false;
  let again = false;
  return async () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        try {
          await task();
        } catch (error) {
          if (!again) throw error;
        }
      } while (again);
    } finally {
      running = false;
    }
  };
}

/** Merges a loaded list with what was pushed or marked read while it was loading. */
export function createNotificationFeed() {
  const latest = createLatest();
  const pushed = new Set<string>();
  return {
    arrived: (id: string) => void pushed.add(id),
    begin() {
      const isCurrent = latest();
      pushed.clear();
      return {
        isCurrent,
        merge(loaded: Notification[], current: Notification[]): Notification[] {
          const known = new Map(current.map((n) => [n.id, n]));
          const ids = new Set(loaded.map((n) => n.id));
          return [
            ...loaded.map((n) => ({ ...n, readAt: n.readAt ?? known.get(n.id)?.readAt ?? null })),
            ...current.filter((n) => pushed.has(n.id) && !ids.has(n.id)),
          ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        },
      };
    },
  };
}
