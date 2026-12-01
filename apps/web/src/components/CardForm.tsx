import type { CardFields, User } from '../lib/types.ts';
import { LABELS } from '../lib/types.ts';
import { formatDay, Labels } from './ui.tsx';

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
            {assignable.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
            {unknown && <option value={values.assigneeId!}>{users.find((u) => u.id === values.assigneeId)?.username ?? 'Unknown user'}</option>}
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
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="row">
        {LABELS.map((label) => (
          <label key={label} className="check">
            <input type="checkbox" checked={chosen.includes(label)}
              onChange={(e) => onChange(LABELS.filter((l) => (l === label ? e.target.checked : chosen.includes(l))))} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CardFacts({ values, users }: { values: CardFields; users: User[] }) {
  return (
    <dl className="stack">
      <div><dt className="caption muted">Title</dt><dd>{values.title}</dd></div>
      <div><dt className="caption muted">Description</dt><dd className="pre">{values.description || 'No description.'}</dd></div>
      <div><dt className="caption muted">Assignee</dt><dd>{values.assigneeId ? users.find((u) => u.id === values.assigneeId)?.username ?? 'Unknown user' : 'Unassigned'}</dd></div>
      <div><dt className="caption muted">Due date</dt><dd>{values.dueDate ? formatDay(values.dueDate) : 'No due date'}</dd></div>
      <div><dt className="caption muted">Labels</dt><dd>{values.labels.length ? <Labels labels={values.labels} /> : 'No labels'}</dd></div>
    </dl>
  );
}
