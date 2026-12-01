import type { Card, CardFields } from './types.ts';

export const FIELDS = ['title', 'description', 'assigneeId', 'dueDate', 'labels'] as const;
export type Field = (typeof FIELDS)[number];
export type Choice = { keep: 'mine' | 'server' } | { keep: 'merged'; value: CardFields[Field] };
export type Choices = Partial<Record<Field, Choice>>;

export type Draft = {
  cardId: string;
  baseVersion: number;
  base: CardFields;
  values: CardFields;
  offline: boolean;
  state: 'editing' | 'conflict' | 'blocked';
  choices?: Choices;
  choicesVersion?: number;
};

export const fieldsOf = (card: CardFields): CardFields => ({
  title: card.title, description: card.description, assigneeId: card.assigneeId, dueDate: card.dueDate, labels: card.labels,
});

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const changesOf = (draft: Pick<Draft, 'base' | 'values'>): Partial<CardFields> =>
  Object.fromEntries(FIELDS.filter((f) => !same(draft.base[f], draft.values[f])).map((f) => [f, draft.values[f]]));

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export function createDraftStore(storage: Storage, userId: string) {
  const key = `p62.drafts.${userId}`;
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let cached: Draft[] = [];
  let unsaved: string | null = null;

  function all(): Draft[] {
    const stored = unsaved ?? storage.getItem(key);
    if (stored !== raw) {
      raw = stored;
      try {
        const parsed = JSON.parse(stored ?? '[]');
        cached = Array.isArray(parsed) ? parsed.filter((d) => d?.cardId && d.base && d.values) : [];
      } catch {
        cached = [];
      }
    }
    return cached;
  }
  function write(drafts: Draft[]) {
    const next = JSON.stringify(drafts);
    try {
      storage.setItem(key, next);
      unsaved = null;
    } catch {
      unsaved = next;
    }
    for (const listener of listeners) listener();
  }
  const get = (cardId: string) => all().find((d) => d.cardId === cardId);
  const remove = (cardId: string) => write(all().filter((d) => d.cardId !== cardId));
  const put = (draft: Draft) => write([...all().filter((d) => d.cardId !== draft.cardId), draft]);

  return {
    all, get, put, remove,
    /** Removes deleted labels, so a draft never sends one back. */
    pruneLabels(existing: string[]) {
      const keep = (fields: CardFields) => ({ ...fields, labels: fields.labels.filter((id) => existing.includes(id)) });
      let changed = false;
      const next = all().flatMap((draft) => {
        const base = keep(draft.base);
        const values = keep(draft.values);
        if (same(base, draft.base) && same(values, draft.values)) return [draft];
        changed = true;
        return same(base, values) ? [] : [{ ...draft, base, values }];
      });
      if (changed) write(next);
    },
    /** False when the draft is already gone, for example after a sync saved it. */
    markConflict(cardId: string) {
      const draft = get(cardId);
      if (draft) put({ ...draft, state: 'conflict', offline: false });
      return !!draft;
    },
    edit(card: Card, values: CardFields, offline: boolean) {
      const existing = get(card.id);
      const base = existing?.base ?? fieldsOf(card);
      if (same(fieldsOf(values), base)) return remove(card.id);
      put({
        cardId: card.id, base, values: fieldsOf(values),
        baseVersion: existing?.baseVersion ?? card.version,
        offline: offline || (existing?.offline ?? false),
        state: existing?.state ?? 'editing',
      });
    },
    rebase(cardId: string, fromVersion: number, toVersion: number) {
      const draft = get(cardId);
      if (draft && draft.baseVersion === fromVersion) put({ ...draft, baseVersion: toVersion });
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type DraftStore = ReturnType<typeof createDraftStore>;
