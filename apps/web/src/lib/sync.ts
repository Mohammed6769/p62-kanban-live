import { ApiError } from './api.ts';
import { changesOf, fieldsOf, same, type Draft, type DraftStore } from './drafts.ts';
import type { Card, CardFields } from './types.ts';

type Deps = {
  store: DraftStore;
  fetchCard(cardId: string): Promise<Card>;
  canEdit(card: Card): boolean;
  save(cardId: string, version: number, changes: Partial<CardFields>): Promise<Card>;
};

export async function syncDrafts({ store, fetchCard, canEdit, save }: Deps) {
  const result = { saved: [] as Card[], conflicts: 0 };
  const mark = (cardId: string, state: Draft['state']) => {
    const latest = store.get(cardId);
    if (!latest) return;
    store.put({ ...latest, state, offline: false });
    result.conflicts++;
  };
  for (const { cardId } of store.all().filter((d) => d.offline)) {
    try {
      const server = await fetchCard(cardId);
      const draft = store.get(cardId);
      if (!draft?.offline) continue;
      if (server.archivedAt || !canEdit(server)) mark(cardId, 'blocked');
      else if (server.version !== draft.baseVersion) mark(cardId, 'conflict');
      else {
        const card = await save(cardId, draft.baseVersion, changesOf(draft));
        result.saved.push(card);
        const latest = store.get(cardId);
        if (!latest || same(latest.values, draft.values)) store.remove(cardId);
        else store.put({ ...latest, base: fieldsOf(card), baseVersion: card.version, offline: false });
      }
    } catch (error) {
      if (!(error instanceof ApiError)) continue;
      if (error.code === 'conflict') mark(cardId, 'conflict');
      else if (['not_found', 'forbidden', 'card_archived', 'invalid'].includes(error.code)) mark(cardId, 'blocked');
    }
  }
  return result;
}
