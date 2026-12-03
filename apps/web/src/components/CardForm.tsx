import type { CardFields, User } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { CardLabels } from './CardLabels.tsx';
import { Avatar, formatDay } from './ui.tsx';

export function CardForm({ values, users, onChange }: { values: CardFields; users: User[]; onChange(values: CardFields): void }) {
  const set = (change: Partial<CardFields>) => onChange({ ...values, ...change });
  const assignable = users.filter((u) => u.role !== 'guest');
  const unknown = values.assigneeId && !assignable.some((u) => u.id === values.assigneeId);
  return (
    <div className="stack">
      <label className="field">Title
        <input value={values.title} maxLength={500} required placeholder="Model, year, VIN"
          onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label className="field">Description
        <textarea value={values.description} maxLength={20000} rows={4} placeholder="Km, specs, minimum price"
          onChange={(e) => set({ description: e.target.value })} />
      </label>
      <div className="row">
        <label className="field grow">Assignee
          <select aria-label="Assignee" value={values.assigneeId ?? ''} onChange={(e) => set({ assigneeId: e.target.value || null })}>
            <option value="">Unassigned</option>
            {assignable.map((u) => <option key={u.id} value={u.id}>{u.displayName}</option>)}
            {unknown && <option value={values.assigneeId!}>{users.find((u) => u.id === values.assigneeId)?.displayName ?? 'Unknown user'}</option>}
          </select>
        </label>
        <label className="field grow">Due date
          <input type="date" value={values.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || null })} />
        </label>
      </div>
      <LabelPicker legend="Labels" chosen={values.labels} onChange={(labels) => set({ labels })} />
    </div>
  );
}

export function LabelPicker({ legend, chosen, onChange }: { legend: string; chosen: string[]; onChange(labels: string[]): void }) {
  const labels = useWorkspace().board?.labels ?? [];
  const toggle = (id: string, on: boolean) =>
    onChange(labels.map((l) => l.id).filter((other) => (other === id ? on : chosen.includes(other))));
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="row">
        {labels.map((label) => (
          <label key={label.id} className="check">
            <input type="checkbox" checked={chosen.includes(label.id)} onChange={(e) => toggle(label.id, e.target.checked)} />
            {label.name}
          </label>
        ))}
        {!labels.length && <span className="muted">No labels on this board yet.</span>}
      </div>
    </fieldset>
  );
}

export function CardFacts({ values, users }: { values: CardFields; users: User[] }) {
  const assignee = users.find((u) => u.id === values.assigneeId);
  return (
    <dl className="stack">
      <div><dt className="caption muted">Title</dt><dd>{values.title}</dd></div>
      <div><dt className="caption muted">Description</dt><dd className="pre">{values.description || 'No description.'}</dd></div>
      <div><dt className="caption muted">Assignee</dt><dd>{assignee ? <span className="assignee"><Avatar size="sm" user={assignee} />{assignee.displayName}</span> : values.assigneeId ? 'Unknown user' : 'Unassigned'}</dd></div>
      <div><dt className="caption muted">Due date</dt><dd>{values.dueDate ? formatDay(values.dueDate) : 'No due date'}</dd></div>
      <div><dt className="caption muted">Labels</dt><dd>{values.labels.length ? <CardLabels ids={values.labels} /> : 'No labels'}</dd></div>
    </dl>
  );
}
