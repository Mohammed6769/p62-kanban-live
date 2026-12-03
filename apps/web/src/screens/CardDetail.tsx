import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, messageOf } from '../lib/api.ts';
import { changesOf, fieldsOf, same, type Draft } from '../lib/drafts.ts';
import { describeEvent } from '../lib/history.ts';
import { confirmRemoval, removalRequest, type Removal } from '../lib/removal.ts';
import { canArchive, canComment, canDelete, canEdit, canWrite, isDelivered, restoreColumn } from '../lib/permissions.ts';
import type { Card, CardDetails, CardFields } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { CardFacts, CardForm } from '../components/CardForm.tsx';
import { CommentComposer, CommentList } from '../components/Comments.tsx';
import { MoveMenu } from '../components/MoveMenu.tsx';
import { ConnectionBanner, RejectedBanner } from '../components/Notices.tsx';
import { Avatars, Banner, Confirm, Dialog, ErrorBlock, formatTime, Icon, Skeleton } from '../components/ui.tsx';
import { Conflict } from './Conflict.tsx';

export function CardDetail({ cardId, onClose }: { cardId: string; onClose(): void }) {
  const w = useWorkspace();
  const { api, board, me, users } = w;
  const [details, setDetails] = useState<CardDetails | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const lastKnown = useRef<Card | null>(null);
  const touched = board?.touched[cardId];

  useEffect(() => {
    let stale = false;
    api<CardDetails>('GET', `/api/cards/${cardId}`)
      .then((next) => { if (!stale) { setDetails(next); setLoadError(null); } })
      .catch((error) => { if (!stale) setLoadError(error); });
    return () => { stale = true; };
  }, [api, cardId, touched, reload, w.online]);

  useEffect(() => {
    w.view(cardId);
    w.loadUsers();
    return () => w.view(null);
  }, [cardId]);

  const gone = board?.gone[cardId];
  const live = board?.cards[cardId];
  const fetched = details?.card;
  const newest = live && (!fetched || live.version >= fetched.version) ? live
    : gone !== undefined && fetched && fetched.version < gone ? { ...(lastKnown.current ?? fetched), archivedAt: 'archived' }
      : fetched ?? lastKnown.current;
  if (newest) lastKnown.current = newest;
  const draft = canWrite(me) ? w.draftList.find((d) => d.cardId === cardId) : undefined;
  const close = useCallback(() => { w.review(null); onClose(); }, [onClose]);

  const deleted = gone === Infinity || (loadError instanceof ApiError && loadError.status === 404);
  const card = newest;

  if (!card || !board) {
    return (
      <Dialog title="Card" onClose={close} aside={<button type="button" onClick={close}>Close</button>}>
        <ConnectionBanner />
        {loadError
          ? <ErrorBlock message={deleted ? 'This card is not available.' : 'Could not load the card.'}
              onRetry={deleted ? undefined : () => setReload((n) => n + 1)} />
          : <Skeleton rows={5} label="Loading the card" />}
        {loadError !== null && draft && <KeptDraft draft={draft} />}
      </Dialog>
    );
  }

  const archived = !!card.archivedAt;
  const editable = !deleted && !archived && canEdit(me, card, board.columns);
  return (
    <>
      <Dialog title={card.title} onClose={close} aside={
        <>
          <Avatars people={w.presence.filter((p) => p.cardIds.includes(cardId))} label="Viewing this card" />
          <button type="button" onClick={close}>Close</button>
        </>
      }>
        <ConnectionBanner />
        <RejectedBanner />
        {deleted && <Banner tone="warning">This card was deleted.</Banner>}
        {!deleted && archived && <Banner tone="warning">This card was archived.</Banner>}
        {!deleted && !archived && me.role === 'member' && isDelivered(card.columnId, board.columns) && (
          <Banner tone="info" icon="alert">Only the Coordinator can edit delivered cards.</Banner>
        )}
        {editable
          ? <Editor card={card} draft={draft} onClose={close} />
          : (
            <>
              <CardFacts values={card} users={users} />
              {draft && <KeptDraft draft={draft} />}
            </>
          )}
        <div className="row">
          <span>Column: {board.columns.find((c) => c.id === card.columnId)?.name}</span>
          {editable && <MoveMenu card={card} />}
        </div>
        <div className="split">
          <section className="stack" aria-label="Comments">
            <h3>Comments</h3>
            {details ? <CommentList comments={details.comments} />
              : loadError ? <ErrorBlock message="Could not load comments." onRetry={() => setReload((n) => n + 1)} />
                : <Skeleton label="Loading comments" />}
            {!deleted && !archived && canComment(me, card) && (
              <CommentComposer cardId={cardId} onAdded={() => setReload((n) => n + 1)} />
            )}
          </section>
          <section className="stack" aria-label="Card history">
            <h3>Card history</h3>
            {details ? (
              <ul className="stack">
                {details.history.map((event) => (
                  <li key={event.seq} className="entry">
                    <p className="caption muted">{event.actor?.username ?? 'System'} · {formatTime(event.at)}</p>
                    <p>{describeEvent(event, { columns: board.columns, users })}</p>
                  </li>
                ))}
              </ul>
            ) : loadError ? <ErrorBlock message="Could not load card history." onRetry={() => setReload((n) => n + 1)} />
              : <Skeleton label="Loading card history" />}
          </section>
        </div>
      </Dialog>
      {w.reviewing === cardId && draft && <Conflict draft={draft} onDone={() => w.review(null)} />}
    </>
  );
}

function Editor({ card, draft, onClose }: { card: Card; draft: Draft | undefined; onClose(): void }) {
  const w = useWorkspace();
  const { api, me, users, drafts, online, disconnected, applyReply } = w;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<{ message: string; retry(): void } | null>(null);
  const [asking, setAsking] = useState<Removal | null>(null);
  const shown = useRef(card);
  shown.current = card;
  const [discarded, setDiscarded] = useState<Draft | null>(null);
  const values = draft?.values ?? fieldsOf(card);
  const dirty = !!draft && Object.keys(changesOf(draft)).length > 0;
  const stale = !!draft && (draft.state === 'conflict' || draft.baseVersion !== card.version);

  function edit(next: CardFields) {
    setSaved(false);
    setDiscarded(null);
    drafts.edit(card, next, disconnected);
  }

  async function save() {
    const sent = drafts.get(card.id);
    if (!sent) return;
    setSaving(true);
    setFailure(null);
    try {
      const result = await api<{ card: Card }>('PATCH', `/api/cards/${card.id}`, { version: sent.baseVersion, changes: changesOf(sent) });
      applyReply(result.card);
      const latest = drafts.get(card.id);
      if (!latest || same(latest.values, sent.values)) drafts.remove(card.id);
      else drafts.put({ ...latest, base: fieldsOf(result.card), baseVersion: result.card.version, state: 'editing' });
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiError && error.current) applyReply(error.current);
      if (error instanceof ApiError && error.code === 'conflict') {
        if (drafts.markConflict(card.id)) w.review(card.id);
      } else setFailure({ message: `Could not save. ${messageOf(error)}`, retry: () => void save() });
    } finally {
      setSaving(false);
    }
  }

  const ask = (kind: Removal['kind']) => setAsking(confirmRemoval(kind, shown.current));

  async function remove(removal: Removal) {
    setAsking(null);
    setFailure(null);
    try {
      const result = await api<{ card: Card } | undefined>(...removalRequest(removal, card.id));
      if (removal.kind === 'delete') drafts.remove(card.id);
      onClose();
      if (removal.kind === 'archive') applyReply(result!.card);
    } catch (error) {
      if (error instanceof ApiError && error.current) applyReply(error.current);
      setFailure({ message: messageOf(error), retry: () => ask(removal.kind) });
    }
  }

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {stale && (
        <Banner tone="warning">
          <div className="row">
            <span className="grow">This card changed while you were editing. Nothing was overwritten.</span>
            <button type="button" onClick={() => w.review(card.id)}>Review conflict</button>
          </div>
        </Banner>
      )}
      {draft && !online && <p className="note tone-warning" role="status"><Icon name="offline" />Saved on this device, not synced</p>}
      <CardForm values={values} users={users} onChange={edit} />
      {failure && <ErrorBlock message={failure.message} onRetry={failure.retry} />}
      {discarded && (
        <Banner tone="info" icon="alert">
          <div className="row">
            <span className="grow">Changes discarded.</span>
            <button type="button" onClick={() => { drafts.put(discarded); setDiscarded(null); }}>Undo</button>
          </div>
        </Banner>
      )}
      <div className="row">
        <button type="submit" className="primary" disabled={!dirty || !values.title.trim() || !online || saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" disabled={!dirty || saving} onClick={() => { setDiscarded(draft!); drafts.remove(card.id); }}>Discard changes</button>
        {saved && !dirty && <span className="note tone-success" role="status"><Icon name="check" /><span>Saved</span></span>}
        <span className="grow" />
        {canArchive(me) && <button type="button" disabled={!online} onClick={() => ask('archive')}>Archive card</button>}
        {canDelete(me) && (
          <button type="button" className="danger" disabled={!online} onClick={() => ask('delete')}><Icon name="trash" />Delete card</button>
        )}
      </div>
      {!online && <p className="caption muted">Connect to save, comment, move, archive or delete.</p>}
      {asking && (
        <Confirm
          title={asking.kind === 'archive' ? 'Archive card' : 'Delete card'}
          message={asking.kind === 'archive'
            ? `The Coordinator can restore it to ${restoreColumn(w.board?.columns ?? [])?.name}.`
            : 'Delete this card? This cannot be undone.'}
          action={asking.kind === 'archive' ? 'Archive card' : 'Delete card'}
          danger={asking.kind === 'delete'}
          disabled={!online}
          onCancel={() => setAsking(null)}
          onConfirm={() => void remove(asking)}
        />
      )}
    </form>
  );
}

function KeptDraft({ draft }: { draft: Draft }) {
  const { users, drafts, review } = useWorkspace();
  const [asking, setAsking] = useState(false);
  return (
    <section className="stack panel" aria-label="Your unsaved draft">
      <h3>Your unsaved draft</h3>
      <p className="muted">It cannot be saved. Copy what you need.</p>
      <CardFacts values={draft.values} users={users} />
      <div className="row">
        <button type="button" onClick={() => setAsking(true)}>Discard draft</button>
      </div>
      {asking && (
        <Confirm title="Discard draft" message="Discard your unsaved draft? This cannot be undone." action="Discard draft" danger
          onCancel={() => setAsking(false)} onConfirm={() => { review(null); drafts.remove(draft.cardId); }} />
      )}
    </section>
  );
}
