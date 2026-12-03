import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { messageOf } from '../lib/api.ts';
import { insertMention, mentionAt, suggestions } from '../lib/mentions.ts';
import type { Comment } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { Avatar, ErrorBlock, formatTime } from './ui.tsx';

export function CommentList({ comments }: { comments: Comment[] }) {
  const { users } = useWorkspace();
  if (!comments.length) return <p className="muted">No comments yet.</p>;
  return (
    <ul className="stack">
      {comments.map((c) => (
        <li key={c.id} className="entry">
          <p className="caption muted comment-author">
            <Avatar size="sm" user={users.find((u) => u.id === c.author.id) ?? { displayName: c.author.username }} />
            <span>{c.author.username} · {formatTime(c.createdAt)}</span>
          </p>
          <p className="pre">{c.body}</p>
        </li>
      ))}
    </ul>
  );
}

export function CommentComposer({ cardId, onAdded }: { cardId: string; onAdded(): void }) {
  const { api, users, online, unsent } = useWorkspace();
  const key = `comment:${cardId}`;
  const [text, setText] = useState(() => (unsent.get(key) as string) ?? '');
  const [caret, setCaret] = useState(0);
  const [picked, setPicked] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);

  const mention = hidden ? null : mentionAt(text, caret);
  const found = mention ? suggestions(users, mention.query) : [];
  const keep = (next: string) => { unsent.set(key, next); setText(next); };

  function choose(username: string) {
    const next = insertMention(text, mention!, username);
    flushSync(() => { keep(next.text); setCaret(next.caret); });
    box.current!.focus();
    box.current!.setSelectionRange(next.caret, next.caret);
  }

  async function add() {
    setSending(true);
    setFailure('');
    try {
      await api('POST', `/api/cards/${cardId}/comments`, { body: text });
      keep('');
      onAdded();
    } catch (error) {
      setFailure(messageOf(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <label className="field">Write a comment, @ to mention
        <textarea ref={box} value={text} rows={3} maxLength={10000}
          aria-autocomplete="list"
          onChange={(e) => { keep(e.target.value); setCaret(e.target.selectionStart); setPicked(0); setHidden(false); }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={(e) => {
            if (!found.length) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setPicked((i) => (i + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
            } else if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              choose(found[picked]!.username);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setHidden(true);
            }
          }} />
      </label>
      {found.length > 0 && (
        <ul className="mention-list" role="listbox" aria-label="Mention suggestions">
          {found.map((u, i) => (
            <li key={u.id} role="option" aria-selected={i === picked}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(u.username)}>{u.username}</li>
          ))}
        </ul>
      )}
      {failure && <ErrorBlock message="Could not add the comment." detail={failure} onRetry={() => void add()} />}
      <div className="row">
        <button type="submit" disabled={!text.trim() || !online || sending}>{sending ? 'Adding…' : 'Add comment'}</button>
        {!online && <span className="caption muted">Connect to comment.</span>}
      </div>
    </form>
  );
}
