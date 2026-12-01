import { useEffect, useState } from 'react';
import { messageOf } from '../lib/api.ts';
import { navigate } from '../lib/route.ts';
import type { CardDetails, Notification } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { ErrorBlock, formatTime, Icon, Popover, Skeleton } from './ui.tsx';

const REASONS: Record<Notification['type'], string> = {
  mention: 'You were mentioned',
  reserved: 'Card reserved or in negotiation',
  due_soon: 'Due within 48 hours',
};

export function Bell() {
  const { me, notifications } = useWorkspace();
  if (me.role === 'guest') return null;
  const unread = notifications?.filter((n) => !n.readAt).length ?? 0;
  return (
    <Popover label="Notifications" className="bell-panel" region
      triggerLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      trigger={<><Icon name="bell" />{unread > 0 && <span className="bell-badge">{unread > 99 ? '99+' : unread}</span>}</>}>
      {(close) => <Panel unread={unread} close={close} />}
    </Popover>
  );
}

function Panel({ unread, close }: { unread: number; close(): void }) {
  const { api, board, online, disconnected, notifications, notificationsError, loadNotifications, markRead, markAllRead } = useWorkspace();
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const run = (change: Promise<void>) => { setFailure(''); change.catch((e) => setFailure(messageOf(e))); };

  useEffect(() => {
    const missing = new Set(notifications?.map((n) => n.cardId).filter((id) => !board?.cards[id] && !titles[id]));
    for (const id of missing) {
      api<CardDetails>('GET', `/api/cards/${id}`)
        .then(({ card }) => setTitles((all) => ({ ...all, [id]: card.title })))
        .catch(() => {});
    }
  }, [notifications]);

  return (
    <div className="stack">
      <div className="row">
        <h2 className="grow">Notifications</h2>
        <button type="button" disabled={!unread || !online} onClick={() => run(markAllRead())}>Mark all read</button>
      </div>
      {disconnected && <p className="caption tone-warning">This list may be out of date.</p>}
      {failure && <ErrorBlock message={failure} />}
      {notificationsError
        ? <ErrorBlock message="Could not load notifications." onRetry={loadNotifications} />
        : !notifications
          ? <Skeleton label="Loading notifications" />
          : !notifications.length
            ? <p className="muted">No notifications. Mentions, reservations and due dates appear here.</p>
            : (
              <ul className="stack">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button type="button" className="bell-item" data-read={!!n.readAt} onClick={() => {
                      if (!n.readAt && online) run(markRead(n.id));
                      close();
                      navigate(`/cards/${n.cardId}`);
                    }}>
                      <span className={n.type === 'due_soon' ? 'note tone-warning' : undefined}>
                        {n.type === 'due_soon' && <Icon name="clock" />}{REASONS[n.type]}{!n.readAt && ' · New'}
                      </span>
                      <span>{board?.cards[n.cardId]?.title ?? titles[n.cardId] ?? 'Card'}</span>
                      <span className="caption muted">{formatTime(n.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
    </div>
  );
}
