import { useCallback, useEffect, useRef, useState } from 'react';
import { createLatest } from '../lib/async.ts';
import { messageOf } from '../lib/api.ts';
import { canRestore, restoreColumn } from '../lib/permissions.ts';
import { navigate } from '../lib/route.ts';
import type { Card } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { Link } from '../components/Link.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { ConnectionBanner, DraftNotices } from '../components/Notices.tsx';
import { Banner, Confirm, ErrorBlock, formatTime, Skeleton } from '../components/ui.tsx';
import { CardLabels } from '../components/CardLabels.tsx';

export function Archived() {
  const { api, me, users, board, online, disconnected, applyReply } = useWorkspace();
  const target = restoreColumn(board?.columns ?? [])?.name;
  const [cards, setCards] = useState<Card[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [asking, setAsking] = useState<Card | null>(null);
  const [restored, setRestored] = useState(false);
  const [failures, setFailures] = useState<Record<string, string>>({});

  const begin = useRef(createLatest()).current;
  const load = useCallback(() => {
    const isCurrent = begin();
    api<{ cards: Card[] }>('GET', '/api/cards/archived')
      .then((r) => { if (isCurrent()) { setCards(r.cards); setLoadFailed(false); } })
      .catch(() => { if (isCurrent()) setLoadFailed(true); });
  }, [api]);
  useEffect(() => { if (!disconnected) load(); }, [load, board?.lastSeq, online, disconnected]);

  async function restore(card: Card) {
    setAsking(null);
    setRestored(false);
    setFailures(({ [card.id]: _, ...rest }) => rest);
    try {
      const result = await api<{ card: Card }>('POST', `/api/cards/${card.id}/restore`, { version: card.version });
      applyReply(result.card);
      setRestored(true);
      load();
    } catch (error) {
      setFailures((all) => ({ ...all, [card.id]: messageOf(error) }));
    }
  }

  return (
    <main className="page">
      <header className="topbar">
        <Link to="/" className="button">Back to Board</Link>
        <h1>Archived cards</h1>
        <ThemeToggle />
      </header>
      <ConnectionBanner />
      <DraftNotices />
      {restored && <Banner tone="success">Card restored to {target}.</Banner>}
      {disconnected && cards && <p className="caption tone-warning">This list may be out of date.</p>}
      {loadFailed && <ErrorBlock message="Could not load archived cards." onRetry={load} />}
      {!cards ? !loadFailed && <Skeleton label="Loading archived cards" />
        : !cards.length ? <p className="muted">No archived cards. Archived cards appear here.</p>
          : (
            <table>
              <thead><tr><th>Card</th><th>Assignee</th><th>Labels</th><th>Archived on</th><th>Actions</th></tr></thead>
              <tbody>
                {cards.map((card) => (
                  <tr key={card.id}>
                    <td>{card.title}</td>
                    <td data-label="Assignee">{users.find((u) => u.id === card.assigneeId)?.displayName ?? 'Unassigned'}</td>
                    <td data-label="Labels">{card.labels.length ? <CardLabels ids={card.labels} /> : 'No labels'}</td>
                    <td data-label="Archived on">{formatTime(card.archivedAt!)}</td>
                    <td>
                      <div className="row">
                        <button type="button" onClick={() => navigate(`/archived/${card.id}`)}>View</button>
                        {canRestore(me.role) && (
                          <button type="button" className="primary" disabled={!online} onClick={() => setAsking(card)}>Restore</button>
                        )}
                      </div>
                      {failures[card.id] && <ErrorBlock message={failures[card.id]!} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      {asking && (
        <Confirm title="Restore card" message={`Restore to ${target}?`} action="Restore" disabled={!online}
          onCancel={() => setAsking(null)} onConfirm={() => void restore(asking)} />
      )}
    </main>
  );
}
