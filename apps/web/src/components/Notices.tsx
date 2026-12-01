import { useEffect, useState } from 'react';
import { navigate } from '../lib/route.ts';
import { useWorkspace } from '../workspace.tsx';
import { Banner } from './ui.tsx';

export function ConnectionBanner() {
  const { status, backOnline } = useWorkspace();
  if (status === 'offline') return <Banner tone="warning" icon="offline">Offline. Unsaved card edits stay on this device.</Banner>;
  if (status === 'reconnecting') return <Banner tone="info">Reconnecting…</Banner>;
  if (backOnline) return <Banner tone="success">Back online</Banner>;
  return null;
}

export function DraftNotices() {
  const { me, draftList, review, board } = useWorkspace();
  const waiting = draftList.filter((d) => d.state !== 'editing');
  if (me.role === 'guest' || !waiting.length) return null;
  return (
    <Banner tone="warning">
      <div className="stack">
        <span>Some drafts were not saved. Nothing was overwritten.</span>
        <div className="row">
          {waiting.map((draft) => (
            <button key={draft.cardId} type="button"
              onClick={() => { if (draft.state === 'conflict') review(draft.cardId); navigate(`/cards/${draft.cardId}`); }}>
              {draft.state === 'conflict' ? 'Review conflict' : 'Review draft'}: {board?.cards[draft.cardId]?.title ?? draft.base.title}
            </button>
          ))}
        </div>
      </div>
    </Banner>
  );
}

export function RejectedBanner() {
  const { rejected, dismissRejected } = useWorkspace();
  if (!rejected) return null;
  return (
    <Banner tone="danger" role="alert">
      <div className="row">
        <span className="grow">{rejected}</span>
        <button type="button" onClick={dismissRejected}>Dismiss</button>
      </div>
    </Banner>
  );
}

export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
