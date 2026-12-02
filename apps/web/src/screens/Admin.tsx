import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { messageOf } from '../lib/api.ts';
import { invitableRoles } from '../lib/permissions.ts';
import type { Role, User } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { Link } from '../components/Link.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { ConnectionBanner } from '../components/Notices.tsx';
import { Banner, Confirm, ErrorBlock, formatTime, ROLE_NAMES, Skeleton } from '../components/ui.tsx';

const ROLES = Object.entries(ROLE_NAMES) as [Role, string][];

export function Admin() {
  const { me } = useWorkspace();
  const coordinator = me.role === 'coordinator';
  return (
    <main className="page">
      <header className="topbar">
        <Link to="/" className="button">Back to Board</Link>
        <h1>{coordinator ? 'Admin and invites' : 'Invite'}</h1>
        <ThemeToggle />
      </header>
      <ConnectionBanner />
      {coordinator ? <Manage />
        : invitableRoles(me.role).length ? <InviteForm onInvited={() => {}} />
          : <p>Only the Coordinator can open this page.</p>}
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
      <div className="row">
        <label className="field grow">Username<input value={username} maxLength={50} autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} /></label>
        <label className="field grow">Email (optional)<input type="email" value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field grow">Role
          <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="" disabled>Choose a role</option>
            {invitableRoles(me.role).map((value) => <option key={value} value={value}>{ROLE_NAMES[value]}</option>)}
          </select>
        </label>
      </div>
      <div className="row">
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

function Manage() {
  const { api, me, online, disconnected, loadUsers } = useWorkspace();
  const [users, setUsers] = useState<User[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(() => {
    api<{ users: User[] }>('GET', '/api/users')
      .then((r) => { setUsers(r.users); setLoadFailed(false); loadUsers(); })
      .catch(() => setLoadFailed(true));
  }, [api, loadUsers]);
  useEffect(() => { if (!disconnected) load(); }, [load, online, disconnected]);

  const [chosen, setChosen] = useState<Record<string, Role>>({});
  const [asking, setAsking] = useState<{ user: User; role: Role } | null>(null);
  const [roleSaved, setRoleSaved] = useState(false);
  const [roleError, setRoleError] = useState<{ message: string; user: User; role: Role } | null>(null);

  async function saveRole({ user, role: next }: { user: User; role: Role }) {
    setAsking(null);
    setRoleError(null);
    setRoleSaved(false);
    try {
      await api('PATCH', `/api/users/${user.id}/role`, { role: next });
      setRoleSaved(true);
      setChosen(({ [user.id]: _, ...rest }) => rest);
      load();
    } catch (error) {
      setRoleError({ message: messageOf(error), user, role: next });
    }
  }

  return (
    <>
      <InviteForm onInvited={load} />

      <section className="panel stack" aria-label="Users">
        <h2>Users</h2>
        {roleSaved && <Banner tone="success">Role saved.</Banner>}
        {roleError && <ErrorBlock message="Could not save role." detail={roleError.message} onRetry={() => void saveRole(roleError)} />}
        {loadFailed && <ErrorBlock message="Could not load users." onRetry={load} />}
        {!users ? !loadFailed && <Skeleton label="Loading users" /> : (
          <>
            {users.every((u) => u.id === me.id) && <p className="muted">No other users yet. Invite a user to add them.</p>}
            <table>
              <thead><tr><th>User</th><th>Role</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((user) => {
                  const next = chosen[user.id] ?? user.role;
                  return (
                    <tr key={user.id}>
                      <td>{user.displayName}<span className="caption muted"> @{user.username}{user.email && ` · ${user.email}`}</span></td>
                      <td>
                        <select aria-label={`Role for ${user.username}`} value={next}
                          onChange={(e) => setChosen((all) => ({ ...all, [user.id]: e.target.value as Role }))}>
                          {ROLES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                        </select>
                      </td>
                      <td>
                        <button type="button" disabled={next === user.role || !online} onClick={() => setAsking({ user, role: next })}>Save role</button>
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
          message={`Change the role of ${asking.user.username} from ${ROLE_NAMES[asking.user.role]} to ${ROLE_NAMES[asking.role]}?`}
          onCancel={() => setAsking(null)} onConfirm={() => void saveRole(asking)} />
      )}
    </>
  );
}
