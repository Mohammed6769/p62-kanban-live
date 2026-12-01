import { useEffect, useRef, useState } from 'react';
import { ApiError, messageOf } from '../lib/api.ts';
import { changedSides, differingFields, lastChange, resolve } from '../lib/conflict.ts';
import { FIELDS, type Choice, type Choices, type Draft, type Field } from '../lib/drafts.ts';
import { FIELD_NAMES, formatValue } from '../lib/history.ts';
import { canEdit } from '../lib/permissions.ts';
import type { Card, CardDetails, CardFields, User } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { LabelPicker } from '../components/CardForm.tsx';
import { ConnectionBanner } from '../components/Notices.tsx';
import { Banner, Confirm, Dialog, ErrorBlock, formatTime, Skeleton } from '../components/ui.tsx';

export function Conflict({ draft, onDone }: { draft: Draft; onDone(): void }) {
  const { api, board, me, users, drafts, online, applyReply } = useWorkspace();
  const [server, setServer] = useState<CardDetails | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState('');
  const [changedAgain, setChangedAgain] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [reload, setReload] = useState(0);
  const [fresh, setFresh] = useState(false);
  const { disconnected } = useWorkspace();
  const shownVersion = useRef<number>(undefined);

  useEffect(() => {
    let stale = false;
    setFresh(false);
    if (disconnected && shownVersion.current !== undefined) return;
    setLoadError(null);
    api<CardDetails>('GET', `/api/cards/${draft.cardId}`)
      .then((next) => {
        if (stale) return;
        if (shownVersion.current !== undefined && shownVersion.current !== next.card.version) setChangedAgain(true);
        shownVersion.current = next.card.version;
        setServer(next);
        setFresh(true);
        applyReply(next.card);
      })
      .catch((error) => { if (!stale) setLoadError(error); });
    return () => { stale = true; };
  }, [api, draft.cardId, reload, online, disconnected]);

  const card = server?.card;
  const choices: Choices = card && draft.choicesVersion === card.version ? draft.choices ?? {} : {};
  const fields = card ? differingFields(draft.values, card) : [];
  const missing = loadError instanceof ApiError && loadError.status === 404;
  const locked = missing || (!!card && !!board && !canEdit(me.role, card, board.columns));
  const resolved = card ? resolve(draft.values, card, choices) : { complete: false, changes: {} };
  const mergedTitleEmpty = choices.title?.keep === 'merged' && !String(choices.title.value).trim();

  const choose = (field: Field, choice: Choice) =>
    drafts.put({ ...drafts.get(draft.cardId)!, choices: { ...choices, [field]: choice }, choicesVersion: card!.version });

  function discard() {
    drafts.remove(draft.cardId);
    onDone();
  }

  async function save() {
    if (!Object.keys(resolved.changes).length) return setDiscarding(true);
    setSaving(true);
    setSaveError('');
    try {
      const result = await api<{ card: Card }>('PATCH', `/api/cards/${draft.cardId}`, { version: card!.version, changes: resolved.changes });
      applyReply(result.card);
      discard();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'conflict') {
        setFresh(false);
        setReload((n) => n + 1);
      } else setSaveError(messageOf(error));
    } finally {
      setSaving(false);
    }
  }

  const empty = !!card && !fields.length;
  return (
    <Dialog title="Resolve conflict" onClose={onDone}>
      <ConnectionBanner />
      {empty
        ? <Banner tone="success">Your draft matches the server version.</Banner>
        : <Banner tone="warning">This card changed while you were editing. Nothing was overwritten.</Banner>}
      {changedAgain && <Banner tone="warning">The server version changed again. Check it and choose again.</Banner>}
      {locked && <Banner tone="warning">{missing ? 'This card is not available.' : 'This card can no longer be edited.'} Copy what you need from your draft.</Banner>}
      {loadError !== null && !missing && (
        <ErrorBlock message="Could not load the server version." onRetry={() => setReload((n) => n + 1)} />
      )}

      {!card && (
        <div className="conflict-values">
          <div className="conflict-value stack">
            <h3>Your draft</h3>
            {FIELDS.map((f) => <Value key={f} field={f} values={draft.values} users={users} />)}
          </div>
          {loadError === null && <Skeleton label="Loading the server version" />}
        </div>
      )}

      {card && fields.map((field) => {
        const change = lastChange(server!.history, field);
        const choice = choices[field];
        const changed = changedSides(draft.base, draft.values, card, field);
        return (
          <fieldset key={field}>
            <legend>{FIELD_NAMES[field]}</legend>
            <div className="stack">
              <div className="conflict-values">
                <div className="conflict-value">
                  <p className="caption muted">Your draft{changed.draft ? ' · Changed' : ''}</p>
                  <p className="pre">{formatValue(field, draft.values[field], users, board?.labels)}</p>
                </div>
                <div className="conflict-value">
                  <p className="caption muted">
                    Server version{changed.server ? ' · Changed' : ''}{change ? ` · ${change.actor?.username ?? 'System'}, ${formatTime(change.at)}` : ''}
                  </p>
                  <p className="pre">{formatValue(field, card[field], users, board?.labels)}</p>
                </div>
              </div>
              {!locked && (
                <>
                  <div className="row">
                    {(['mine', 'server', 'merged'] as const).map((keep) => (
                      <label key={keep} className="check">
                        <input type="radio" name={`keep-${field}`} checked={choice?.keep === keep}
                          onChange={() => choose(field, keep === 'merged' ? { keep, value: draft.values[field] } : { keep })} />
                        {keep === 'mine' ? 'Mine' : keep === 'server' ? 'Server' : 'Edit merged'}
                      </label>
                    ))}
                  </div>
                  {choice?.keep === 'merged' && (
                    <Merged field={field} value={choice.value} users={users} onChange={(value) => choose(field, { keep: 'merged', value })} />
                  )}
                </>
              )}
            </div>
          </fieldset>
        );
      })}

      {card && fields.length > 0 && fields.length < FIELDS.length && (
        <details>
          <summary>Unchanged fields</summary>
          <div className="stack">
            {FIELDS.filter((f) => !fields.includes(f)).map((f) => <Value key={f} field={f} values={card} users={users} />)}
          </div>
        </details>
      )}
      {saveError && <ErrorBlock message="Could not save." detail={saveError} onRetry={() => void save()} />}

      <div className="row">
        {empty && <button type="button" className="primary" onClick={discard}>Close</button>}
        {!empty && !locked && (
          <>
            <button type="button" className="primary" disabled={!resolved.complete || mergedTitleEmpty || !online || !fresh || saving}
              onClick={() => void save()}>{saving ? 'Saving…' : 'Save my choices'}</button>
            <button type="button" disabled={!card} onClick={() => setDiscarding(true)}>Use server version</button>
          </>
        )}
        {!empty && <button type="button" onClick={onDone}>Back to card, keep draft</button>}
      </div>
      {discarding && (
        <Confirm title="Use server version" message="Discard your draft and keep the server version?" action="Discard draft" danger
          onCancel={() => setDiscarding(false)} onConfirm={discard} />
      )}
    </Dialog>
  );
}

function Value({ field, values, users }: { field: Field; values: CardFields; users: User[] }) {
  const labels = useWorkspace().board?.labels;
  return (
    <div>
      <p className="caption muted">{FIELD_NAMES[field]}</p>
      <p className="pre">{formatValue(field, values[field], users, labels)}</p>
    </div>
  );
}

function Merged({ field, value, users, onChange }: {
  field: Field; value: CardFields[Field]; users: User[]; onChange(value: CardFields[Field]): void;
}) {
  const label = `Merged ${FIELD_NAMES[field]!.toLowerCase()}`;
  if (field === 'labels') return <LabelPicker legend={label} chosen={value as string[]} onChange={onChange} />;
  if (field === 'description') {
    return <textarea aria-label={label} rows={4} maxLength={20000} value={value as string} onChange={(e) => onChange(e.target.value)} />;
  }
  if (field === 'assigneeId') {
    return (
      <select aria-label={label} value={(value as string | null) ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Unassigned</option>
        {users.filter((u) => u.role !== 'guest').map((u) => <option key={u.id} value={u.id}>{u.displayName}</option>)}
      </select>
    );
  }
  return (
    <input aria-label={label} type={field === 'dueDate' ? 'date' : 'text'} maxLength={500} value={(value as string | null) ?? ''}
      onChange={(e) => onChange(field === 'dueDate' ? e.target.value || null : e.target.value)} />
  );
}
