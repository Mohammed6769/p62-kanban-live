import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { messageOf } from '../lib/api.ts';
import { PERMISSIONS, type LabelColor, type Permission, type Permissions, type WorkspaceRole } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { ColorSelect } from './LabelManager.tsx';
import { Banner, Confirm, ErrorBlock, Skeleton } from './ui.tsx';

export const PERMISSION_NAMES: Record<Permission, string> = {
  can_create_cards: 'Create cards',
  can_move_cards: 'Move cards',
  can_edit_cards: 'Edit cards',
  can_delete_or_archive_cards: 'Delete or archive cards',
  can_manage_labels: 'Manage labels',
  can_manage_columns: 'Manage columns',
  can_comment: 'Comment',
  can_invite: 'Invite people',
};

const noPermissions = Object.fromEntries(PERMISSIONS.map((p) => [p, false])) as Permissions;

function PermissionBoxes({ label, value, onChange }: { label: string; value: Permissions; onChange(next: Permissions): void }) {
  return (
    <fieldset className="perm-grid" aria-label={label}>
      {PERMISSIONS.map((permission) => (
        <label key={permission} className="perm">
          <input type="checkbox" checked={value[permission]} onChange={(e) => onChange({ ...value, [permission]: e.target.checked })} />
          {PERMISSION_NAMES[permission]}
        </label>
      ))}
    </fieldset>
  );
}

export function Roles({ onChanged }: { onChanged(): void }) {
  const { api, online } = useWorkspace();
  const [roles, setRoles] = useState<WorkspaceRole[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [failure, setFailure] = useState('');
  const [saved, setSaved] = useState('');
  const [asking, setAsking] = useState<WorkspaceRole | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<LabelColor>('purple');
  const [permissions, setPermissions] = useState<Permissions>(noPermissions);

  const load = useCallback(() => {
    api<{ roles: WorkspaceRole[] }>('GET', '/api/roles')
      .then((r) => { setRoles(r.roles); setLoadFailed(false); })
      .catch(() => setLoadFailed(true));
  }, [api]);
  useEffect(load, [load]);

  async function run(method: string, path: string, body: unknown, message: string): Promise<boolean> {
    setFailure('');
    setSaved('');
    try {
      await api(method, path, body);
      setSaved(message);
      load();
      onChanged();
      return true;
    } catch (error) {
      setFailure(messageOf(error));
      return false;
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (await run('POST', '/api/roles', { name, color, permissions }, 'Role created.')) {
      setName('');
      setPermissions(noPermissions);
    }
  }

  return (
    <section className="panel stack" aria-label="Roles and permissions">
      <h2>Roles &amp; Permissions</h2>
      <p className="muted">Coordinator, Member and Guest always exist. Add your own roles with the permissions you choose.</p>
      {saved && <Banner tone="success">{saved}</Banner>}
      {failure && <ErrorBlock message="Could not save the role." detail={failure} />}
      {loadFailed && <ErrorBlock message="Could not load roles." onRetry={load} />}
      {!roles ? !loadFailed && <Skeleton label="Loading roles" /> : (
        <>
          {!roles.length && <p className="muted">No custom roles yet. Create one below.</p>}
          <ul className="stack">
            {roles.map((role) => (
              <RoleRow key={role.id} role={role} online={online} onDelete={() => setAsking(role)}
                onSave={(changes) => run('PATCH', `/api/roles/${role.id}`, changes, 'Role saved.')} />
            ))}
          </ul>
        </>
      )}
      <form className="stack" aria-label="Create a role" onSubmit={(e) => void create(e)}>
        <h3>New role</h3>
        <div className="role-head">
          <label className="field grow">Role name<input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></label>
          <ColorSelect label="New role color" value={color} onChange={setColor} />
          <div className="preview" aria-hidden="true">
            <span className="caption muted">Preview</span>
            <span className={`label label-${color}`}>{name.trim() || 'Role name'}</span>
          </div>
        </div>
        <PermissionBoxes label="New role permissions" value={permissions} onChange={setPermissions} />
        <div className="row">
          <button type="submit" className="primary" disabled={!name.trim() || !online}>Create role</button>
        </div>
      </form>
      {asking && (
        <Confirm title="Delete role" action="Delete role" danger disabled={!online}
          message={`Delete "${asking.name}"? ${asking.memberCount} member${asking.memberCount === 1 ? '' : 's'} with this role become Members.`}
          onCancel={() => setAsking(null)}
          onConfirm={() => { const role = asking; setAsking(null); void run('DELETE', `/api/roles/${role.id}`, undefined, 'Role deleted.'); }} />
      )}
    </section>
  );
}

function RoleRow({ role, online, onSave, onDelete }: {
  role: WorkspaceRole; online: boolean; onSave(changes: Partial<Pick<WorkspaceRole, 'name' | 'color' | 'permissions'>>): Promise<boolean>; onDelete(): void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(role.name);
  const [color, setColor] = useState(role.color);
  const [permissions, setPermissions] = useState(role.permissions);
  useEffect(() => { setName(role.name); setColor(role.color); setPermissions(role.permissions); }, [role]);
  const changes = {
    ...(name.trim() !== role.name && { name }),
    ...(color !== role.color && { color }),
    ...(PERMISSIONS.some((p) => permissions[p] !== role.permissions[p]) && { permissions }),
  };
  const active = PERMISSIONS.filter((p) => role.permissions[p]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (await onSave(changes)) setEditing(false);
  }
  return (
    <li className="role-card" aria-label={`Custom role ${role.name}`}>
      <div className="role-summary">
        <span className={`label label-${role.color}`}>{role.name}</span>
        <span className="caption muted">{role.memberCount} member{role.memberCount === 1 ? '' : 's'}</span>
        <span className="grow" />
        <button type="button" aria-expanded={editing} aria-label={`Edit role ${role.name}`} onClick={() => setEditing(!editing)}>{editing ? 'Close' : 'Edit'}</button>
        <button type="button" className="danger" aria-label={`Delete role ${role.name}`} disabled={!online} onClick={onDelete}>Delete</button>
      </div>
      <ul className="pills" aria-label={`Active permissions of ${role.name}`}>
        {active.length ? active.map((p) => <li key={p} className="pill">{PERMISSION_NAMES[p]}</li>) : <li className="caption muted">No permissions</li>}
      </ul>
      {editing && (
        <form className="stack" aria-label={`Role ${role.name}`} onSubmit={(e) => void save(e)}>
          <div className="role-head">
            <label className="field grow">Name of {role.name}<input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></label>
            <ColorSelect label={`Color of ${role.name}`} value={color} onChange={setColor} />
            <div className="preview" aria-hidden="true">
              <span className="caption muted">Preview</span>
              <span className={`label label-${color}`}>{name.trim() || 'Role name'}</span>
            </div>
          </div>
          <PermissionBoxes label={`Permissions of ${role.name}`} value={permissions} onChange={setPermissions} />
          <div className="row">
            <button type="submit" className="primary" disabled={!Object.keys(changes).length || !name.trim() || !online}>Save role</button>
          </div>
        </form>
      )}
    </li>
  );
}
