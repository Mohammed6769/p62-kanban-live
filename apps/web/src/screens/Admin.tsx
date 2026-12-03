import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { messageOf } from '../lib/api.ts';
import { invitableRoles } from '../lib/permissions.ts';
import type { AssignableRole, Role, User, WorkspaceInfo } from '../lib/types.ts';
import { Roles } from '../components/Roles.tsx';
import { SiteAdmin } from '../components/SiteAdmin.tsx';
import { useWorkspace } from '../workspace.tsx';
import { Link } from '../components/Link.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { ConnectionBanner } from '../components/Notices.tsx';
import { Avatar, Banner, Confirm, ErrorBlock, formatTime, RoleBadge, ROLE_NAMES, Skeleton } from '../components/ui.tsx';

const ROLES = Object.entries(ROLE_NAMES) as [Role, string][];
const choiceOf = (user: User) => (user.customRole ? `custom:${user.customRole.id}` : user.role);

export function Admin() {
  const { api, me } = useWorkspace();
  const [site, setSite] = useState(false);
  const coordinator = me.role === 'coordinator';
  const manager = coordinator || invitableRoles(me).length > 0;
  return (
    <main className="page">
      <div className="admin">
        <header className="topbar">
          <Link to="/" className="button">Back to Board</Link>
          <h1>{coordinator ? 'Admin and invites' : 'Invite'}</h1>
          <ThemeToggle />
        </header>
        {me.siteAdmin && (
          <div className="tabs" role="group" aria-label="Admin view">
            <button type="button" aria-pressed={!site} onClick={() => setSite(false)}>This board</button>
            <button type="button" aria-pressed={site} onClick={() => setSite(true)}>All accounts</button>
          </div>
        )}
        {coordinator && !site && <p className="muted">Manage your workspace team: invite people, define roles and choose who can do what.</p>}
        <ConnectionBanner />
        {site ? <SiteAdmin api={api} selfId={me.id} />
          : manager ? <Manage coordinator={coordinator} /> : <p>Only the Coordinator can open this page.</p>}
      </div>
    </main>
  );
}

function InviteForm({ onInvited }: { onInvited(): void }) {
  const { api, me, online } = useWorkspace();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState<{ link: string; expiresAt: string } | null>(null);
  const [inviteError, setInviteError] = useState('');

  async function send(event?: FormEvent) {
    event?.preventDefault();
    setInviting(true);
    setInviteError('');
    setInvite(null);
    try {
      const result = await api<{ invitePath: string; expiresAt: string }>('POST', '/api/invites',
        { username, role, ...(email && { email }) });
      setInvite({ link: location.origin + result.invitePath, expiresAt: result.expiresAt });
      setUsername('');
      setEmail('');
      setRole('');
      onInvited();
    } catch (error) {
      setInviteError(messageOf(error));
    } finally {
      setInviting(false);
    }
  }

  return (
    <form className="panel stack" aria-label="Invite user" onSubmit={(e) => void send(e)}>
      <h2>Invite user</h2>
      <div className="invite-bar">
        <label className="field grow">Username<input value={username} maxLength={50} autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} /></label>
        <label className="field grow">Email (optional)<input type="email" value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field grow">Role
          <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="" disabled>Choose a role</option>
            {invitableRoles(me).map((value) => <option key={value} value={value}>{ROLE_NAMES[value]}</option>)}
          </select>
        </label>
        <button type="submit" className="primary" disabled={!username || !role || !online || inviting}>
          {inviting ? 'Inviting…' : 'Invite user'}
        </button>
      </div>
      {inviteError && <ErrorBlock message="Could not invite user." detail={inviteError} onRetry={() => void send()} />}
      {invite && (
        <>
          <Banner tone="success">Invite created.</Banner>
          <label className="field">Invite link<input readOnly value={invite.link} onFocus={(e) => e.target.select()} /></label>
          <p className="muted">Give this link to the user. It works once and expires on {formatTime(invite.expiresAt)}.</p>
        </>
      )}
    </form>
  );
}

function copyText(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const done = document.execCommand('copy');
  field.remove();
  return done;
}

function BoardCode({ coordinator }: { coordinator: boolean }) {
  const { api, online, boardName, reloadWorkspaces } = useWorkspace();
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [failure, setFailure] = useState('');
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState(boardName);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api<{ workspace: WorkspaceInfo }>('GET', '/api/workspaces/current')
      .then((r) => { setWorkspace(r.workspace); setName(r.workspace.name); })
      .catch((error) => setFailure(messageOf(error)));
  }, [api]);

  async function copy() {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(workspace!.joinCode!);
      else if (!copyText(workspace!.joinCode!)) throw new Error('copy failed');
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFailure('Could not copy. Select the code and copy it yourself.');
    }
  }
  async function regenerate() {
    setFailure('');
    try {
      const { joinCode } = await api<{ joinCode: string }>('POST', '/api/workspaces/join-code/regenerate', {});
      setWorkspace((current) => current && { ...current, joinCode });
    } catch (error) {
      setFailure(messageOf(error));
    }
  }
  async function rename(event: FormEvent) {
    event.preventDefault();
    setFailure('');
    setSaved(false);
    try {
      const r = await api<{ workspace: WorkspaceInfo }>('PATCH', '/api/workspaces/current', { name });
      setWorkspace(r.workspace);
      setSaved(true);
      reloadWorkspaces();
    } catch (error) {
      setFailure(messageOf(error));
    }
  }

  return (
    <section className="panel stack" aria-label="Board settings">
      <div className="code-bar">
        <span className="caption muted">Board join code</span>
        <code aria-label="Board join code">{workspace?.joinCode ?? '…'}</code>
        <button type="button" disabled={!workspace?.joinCode} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy code'}</button>
        {coordinator && <button type="button" disabled={!online} onClick={() => void regenerate()}>Regenerate code</button>}
      </div>
      <p className="caption muted">Anyone signed in who enters this code joins as a Guest. Change their role in the Users table.</p>
      {coordinator && (
        <form className="code-bar" aria-label="Rename board" onSubmit={(e) => void rename(e)}>
          <label className="field grow">Board name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <button type="submit" disabled={!online || name.trim().length < 2 || name.trim() === workspace?.name}>Rename board</button>
        </form>
      )}
      {saved && <Banner tone="success">Board renamed.</Banner>}
      {failure && <ErrorBlock message={failure} />}
    </section>
  );
}

function Manage({ coordinator }: { coordinator: boolean }) {
  const { api, me, online, disconnected, loadUsers } = useWorkspace();
  const [users, setUsers] = useState<User[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(() => {
    api<{ users: User[] }>('GET', '/api/users')
      .then((r) => { setUsers(r.users); setLoadFailed(false); loadUsers(); })
      .catch(() => setLoadFailed(true));
  }, [api, loadUsers]);
  useEffect(() => { if (!disconnected) load(); }, [load, online, disconnected]);

  const [roles, setRoles] = useState<AssignableRole[]>([]);
  const loadRoles = useCallback(() => {
    api<{ roles: AssignableRole[] }>('GET', coordinator ? '/api/roles' : '/api/roles/assignable').then((r) => setRoles(r.roles)).catch(() => {});
  }, [api, coordinator]);
  useEffect(() => { if (!disconnected) loadRoles(); }, [loadRoles, online, disconnected]);

  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<{ user: User; choice: string } | null>(null);
  const [roleSaved, setRoleSaved] = useState(false);
  const [roleError, setRoleError] = useState<{ message: string; user: User; choice: string } | null>(null);
  const choiceName = (choice: string) => choice.startsWith('custom:')
    ? roles.find((r) => r.id === choice.slice(7))?.name ?? 'custom role'
    : ROLE_NAMES[choice as Role];

  async function saveRole({ user, choice: next }: { user: User; choice: string }) {
    setAsking(null);
    setRoleError(null);
    setRoleSaved(false);
    try {
      await api('PATCH', `/api/users/${user.id}/role`, next.startsWith('custom:') ? { customRoleId: next.slice(7) } : { role: next });
      setRoleSaved(true);
      setChosen(({ [user.id]: _, ...rest }) => rest);
      load();
    } catch (error) {
      setRoleError({ message: messageOf(error), user, choice: next });
    }
  }

  return (
    <>
      <BoardCode coordinator={coordinator} />
      <InviteForm onInvited={load} />
      {coordinator && <Roles onChanged={() => { load(); loadRoles(); }} />}

      <section className="panel stack" aria-label="Users">
        <h2>Users</h2>
        {roleSaved && <Banner tone="success">Role saved.</Banner>}
        {roleError && <ErrorBlock message="Could not save role." detail={roleError.message} onRetry={() => void saveRole(roleError)} />}
        {loadFailed && <ErrorBlock message="Could not load users." onRetry={load} />}
        {!users ? !loadFailed && <Skeleton label="Loading users" /> : (
          <>
            {users.every((u) => u.id === me.id) && <p className="muted">No other users yet. Invite a user to add them.</p>}
            <table className="team">
              <thead><tr><th>User</th><th>Current role</th><th>Change role</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((user) => {
                  const next = chosen[user.id] ?? choiceOf(user);
                  return (
                    <tr key={user.id}>
                      <td>
                        <div className="member">
                          <Avatar user={user} />
                          <span>{user.displayName}<span className="caption muted member-meta"> @{user.username}{user.email && ` · ${user.email}`}</span></span>
                        </div>
                      </td>
                      <td><RoleBadge user={user} /></td>
                      <td>
                        <select aria-label={`Role for ${user.username}`} value={next} disabled={!coordinator && user.role === 'coordinator'}
                          onChange={(e) => setChosen((all) => ({ ...all, [user.id]: e.target.value }))}>
                          {ROLES.filter(([value]) => coordinator || value !== 'coordinator' || user.role === 'coordinator')
                            .map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                          {roles.map((role) => <option key={role.id} value={`custom:${role.id}`}>{role.name}</option>)}
                        </select>
                      </td>
                      <td>
                        <button type="button" disabled={next === choiceOf(user) || !online || (!coordinator && user.role === 'coordinator')} onClick={() => setAsking({ user, choice: next })}>Save role</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </section>
      {asking && (
        <Confirm title="Change role" action="Save role" disabled={!online}
          message={`Change the role of ${asking.user.username} from ${choiceName(choiceOf(asking.user))} to ${choiceName(asking.choice)}?`}
          onCancel={() => setAsking(null)} onConfirm={() => void saveRole(asking)} />
      )}
    </>
  );
}
