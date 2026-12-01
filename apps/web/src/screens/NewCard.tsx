import { useState } from 'react';
import { messageOf } from '../lib/api.ts';
import type { Card, CardFields } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { CardForm } from '../components/CardForm.tsx';
import { ConnectionBanner } from '../components/Notices.tsx';
import { Dialog, ErrorBlock } from '../components/ui.tsx';

const EMPTY: CardFields = { title: '', description: '', assigneeId: null, dueDate: null, labels: [] };

export function NewCard({ columnId, onClose }: { columnId: string; onClose(): void }) {
  const { api, board, users, online, unsent, applyReply } = useWorkspace();
  const key = `new:${columnId}`;
  const [values, setValues] = useState(() => (unsent.get(key) as CardFields) ?? EMPTY);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function create() {
    setBusy(true);
    setFailure('');
    try {
      const labels = values.labels.filter((id) => board?.labels.some((l) => l.id === id));
      const { card } = await api<{ card: Card }>('POST', '/api/cards', { columnId, ...values, labels });
      unsent.delete(key);
      applyReply(card);
      onClose();
    } catch (error) {
      setFailure(messageOf(error));
      setBusy(false);
    }
  }
  return (
    <Dialog title="New card" onClose={onClose} aside={<button type="button" onClick={onClose}>Close</button>}>
      <ConnectionBanner />
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <CardForm values={values} users={users} onChange={(next) => { unsent.set(key, next); setValues(next); }} />
        {failure && <ErrorBlock message="Could not create the card." detail={failure} onRetry={() => void create()} />}
        <div className="row">
          <button type="submit" className="primary" disabled={!values.title.trim() || !online || busy}>{busy ? 'Saving…' : 'Create card'}</button>
        </div>
      </form>
    </Dialog>
  );
}
