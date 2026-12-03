import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { messageOf } from '../lib/api.ts';
import { canDeleteLabel } from '../lib/permissions.ts';
import { LABEL_COLORS, type Label, type LabelColor } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { ConnectionBanner } from './Notices.tsx';
import { Confirm, Dialog, ErrorBlock, LabelChip } from './ui.tsx';

const colorName = (color: string) => color[0]!.toUpperCase() + color.slice(1);

export function ColorSelect({ label, value, onChange }: { label: string; value: LabelColor; onChange(color: LabelColor): void }) {
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = LABEL_COLORS[(LABEL_COLORS.indexOf(value) + step + LABEL_COLORS.length) % LABEL_COLORS.length]!;
    onChange(next);
    requestAnimationFrame(() => e.currentTarget.querySelector<HTMLElement>(`[data-color="${next}"]`)?.focus());
  };
  return (
    <div className="swatches" role="radiogroup" aria-label={label} onKeyDown={move}>
      {LABEL_COLORS.map((color) => (
        <button key={color} type="button" role="radio" data-color={color} aria-label={colorName(color)} aria-checked={color === value}
          tabIndex={color === value ? 0 : -1} className={`swatch label-${color}`} onClick={() => onChange(color)}>
          {color === value && <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 6.5l2.5 2.5 4.5-5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        </button>
      ))}
    </div>
  );
}

export function LabelManager({ onClose }: { onClose(): void }) {
  const { api, board, me, online } = useWorkspace();
  const [name, setName] = useState('');
  const [color, setColor] = useState<LabelColor>('gray');
  const [asking, setAsking] = useState<Label | null>(null);
  const [failure, setFailure] = useState('');

  async function run(method: string, path: string, body?: unknown): Promise<boolean> {
    setFailure('');
    try {
      await api(method, path, body);
      return true;
    } catch (error) {
      setFailure(messageOf(error));
      return false;
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    if (await run('POST', '/api/labels', { name, color })) setName('');
  }

  return (
    <Dialog title="Board labels" onClose={onClose} aside={<button type="button" onClick={onClose}>Close</button>}>
      <ConnectionBanner />
      {failure && <ErrorBlock message={failure} />}
      <ul className="stack">
        {board?.labels.map((label) => (
          <LabelRow key={label.id} label={label} online={online}
            onSave={(changes) => run('PATCH', `/api/labels/${label.id}`, changes)}
            onDelete={canDeleteLabel(me) ? () => setAsking(label) : undefined} />
        ))}
      </ul>
      {!board?.labels.length && <p className="muted">No labels yet. Create one below.</p>}
      <form className="row" aria-label="Create a label" onSubmit={(e) => void create(e)}>
        <label className="field grow">New label<input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></label>
        <ColorSelect label="New label color" value={color} onChange={setColor} />
        <button type="submit" className="primary" disabled={!name.trim() || !online}>Create label</button>
      </form>
      {asking && (
        <Confirm title="Delete label" action="Delete label" danger disabled={!online}
          message={`Delete "${asking.name}"? It is removed from every card, including archived cards.`}
          onCancel={() => setAsking(null)}
          onConfirm={() => { setAsking(null); void run('DELETE', `/api/labels/${asking.id}`); }} />
      )}
    </Dialog>
  );
}

function LabelRow({ label, online, onSave, onDelete }: {
  label: Label; online: boolean; onSave(changes: Partial<Label>): Promise<boolean>; onDelete?: () => void;
}) {
  const [typed, setTyped] = useState<Partial<Label>>({});
  const next = { ...label, ...typed };
  const changes: Partial<Label> = {
    ...(next.name.trim() !== label.name && { name: next.name }),
    ...(next.color !== label.color && { color: next.color }),
  };
  async function save(event: FormEvent) {
    event.preventDefault();
    if (await onSave(changes)) setTyped({});
  }
  return (
    <li>
      <form className="row" aria-label={`Label ${label.name}`} onSubmit={(e) => void save(e)}>
        <LabelChip label={next} />
        <span className="grow">
          <input aria-label={`Name of ${label.name}`} value={next.name} maxLength={50}
            onChange={(e) => setTyped((t) => ({ ...t, name: e.target.value }))} />
        </span>
        <ColorSelect label={`Color of ${label.name}`} value={next.color} onChange={(color) => setTyped((t) => ({ ...t, color }))} />
        <button type="submit" disabled={!Object.keys(changes).length || !next.name.trim() || !online}>Save</button>
        {onDelete && <button type="button" className="danger" disabled={!online} onClick={onDelete}>Delete</button>}
      </form>
    </li>
  );
}
