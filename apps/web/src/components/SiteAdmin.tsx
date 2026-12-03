import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { messageOf, type Api } from '../lib/api.ts';
import { passwordLabel } from '../lib/admin.ts';
import type { Overview, OverviewUser, Role } from '../lib/types.ts';
import { Avatar, Banner, Confirm, Dialog, ErrorBlock, formatTime, ROLE_NAMES, Skeleton } from './ui.tsx';

type Asking = { title: string; message: string; action: string; danger?: boolean; done: string; run(): Promise<unknown> };

export function SiteAdmin({ api, selfId }: { api: Api; selfId: string }) {
  const [data, setData] = useState<Overview | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [resetting, setResetting] = useState<OverviewUser | null>(null);
  const [saved, setSaved] = useState('');
  const [failure, setFailure] = useState('');

  const load = useCallback(() => {
    api<Overview>('GET', '/api/site-admin/overview').then((r) => { setData(r); setLoadFailed(false); }).catch(() => setLoadFailed(true));
  }, [api]);
  useEffect(load, [load]);

  async function perform({ run, done }: Pick<Asking, 'run' | 'done'>) {
    setAsking(null);
    setSaved('');
    setFailure('');
    try {
      await run();
      setSaved(done);
    } catch (error) {
      setFailure(messageOf(error));
    }
    load();
  }

  const changeRole = (user: OverviewUser, workspace: OverviewUser['workspaces'][number], role: Role) => setAsking({
    title: 'Change role', action: 'Save role', done: 'Role saved.',
    message: `Change the role of ${user.username} in ${workspace.name} to ${ROLE_NAMES[role]}?`,
    run: () => api('PATCH', `/api/site-admin/workspaces/${workspace.id}/members`, { userId: user.id, role }),
  });

  if (!data) return loadFailed ? <ErrorBlock message="Could not load the site overview." onRetry={load} /> : <Skeleton label="Loading the site overview" />;
  return (
    <>
      {saved && <Banner tone="success">{saved}</Banner>}
      {failure && <ErrorBlock message={failure} />}
      {loadFailed && <ErrorBlock message="Could not refresh the site overview." onRetry={load} />}

      <section className="panel stack" aria-label="All accounts">
        <h2>Accounts <span className="count">({data.users.length})</span></h2>
        <p className="caption muted">Passwords are stored only as salted scrypt hashes and cannot be read. Set a new one to give someone access again.</p>
        <table className="team">
          <thead><tr><th>Account</th><th>Password</th><th>Workspaces and roles</th><th>Actions</th></tr></thead>
          <tbody>
            {data.users.map((user) => (
              <tr key={user.id}>
                <td>
                  <div className="member">
                    <Avatar user={user} />
                    <span>{user.displayName}<span className="caption muted member-meta">@{user.username}{user.email && ` · ${user.email}`}{user.siteAdmin && ' · Site admin'}</span></span>
                  </div>
                </td>
                <td className="caption">{passwordLabel(user)}</td>
                <td>
                  {!user.workspaces.length && <span className="caption muted">None</span>}
                  <ul className="memberships">
                    {user.workspaces.map((workspace) => (
                      <li key={workspace.id}>
                        <span className="caption">{workspace.name}{workspace.customRole && ` · ${workspace.customRole}`}</span>
                        <select aria-label={`Role of ${user.username} in ${workspace.name}`} value={workspace.role}
                          onChange={(e) => changeRole(user, workspace, e.target.value as Role)}>
                          {Object.entries(ROLE_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                        </select>
                      </li>
                    ))}
                  </ul>
                </td>
                <td>
                  {user.active && (
                    <div className="row">
                      <button type="button" aria-label={`Reset password of ${user.username}`} onClick={() => setResetting(user)}>Reset password</button>
                      {!user.siteAdmin && user.id !== selfId && (
                        <button type="button" className="danger" aria-label={`Delete account ${user.username}`}
                          onClick={() => setAsking({
                            title: 'Delete account', action: 'Delete account', danger: true, done: 'Account deleted.',
                            message: `Delete ${user.username}? They can no longer sign in and leave every workspace. Their cards, comments and history stay.`,
                            run: () => api('DELETE', `/api/site-admin/users/${user.id}`),
                          })}>Delete</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel stack" aria-label="All workspaces">
        <h2>Workspaces <span className="count">({data.workspaces.length})</span></h2>
        <table className="team">
          <thead><tr><th>Workspace</th><th>Members</th><th>Cards</th><th>Actions</th></tr></thead>
          <tbody>
            {data.workspaces.map((workspace) => (
              <tr key={workspace.id}>
                <td>{workspace.name}</td>
                <td>{workspace.memberCount}</td>
                <td>{workspace.cardCount}</td>
                <td>
                  <button type="button" className="danger" aria-label={`Delete workspace ${workspace.name}`}
                    onClick={() => setAsking({
                      title: 'Delete workspace', action: 'Delete workspace', danger: true, done: 'Workspace deleted.',
                      message: `Delete ${workspace.name}? It disappears for every member. Its cards and history stay in the database.`,
                      run: () => api('DELETE', `/api/site-admin/workspaces/${workspace.id}`),
                    })}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel stack" aria-label="Active invites">
        <h2>Active invites <span className="count">({data.invites.length})</span></h2>
        {!data.invites.length ? <p className="muted">No active invites.</p> : (
          <table className="team">
            <thead><tr><th>Invited</th><th>Workspace</th><th>Role</th><th>Expires</th></tr></thead>
            <tbody>
              {data.invites.map((invite) => (
                <tr key={`${invite.userId}:${invite.workspaceId}`}>
                  <td>{invite.username}{invite.createdBy && <span className="caption muted member-meta">by {invite.createdBy}</span>}</td>
                  <td>{invite.workspaceName}</td>
                  <td>{ROLE_NAMES[invite.role]}</td>
                  <td>{formatTime(invite.expiresAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {asking && <Confirm title={asking.title} message={asking.message} action={asking.action} danger={asking.danger}
        onCancel={() => setAsking(null)} onConfirm={() => void perform(asking)} />}
      {resetting && (
        <ResetPassword user={resetting} onClose={() => setResetting(null)}
          onSet={(password) => {
            setResetting(null);
            void perform({ done: `New password set for ${resetting.username}.`, run: () => api('POST', `/api/site-admin/users/${resetting.id}/password`, { password }) });
          }} />
      )}
    </>
  );
}

function ResetPassword({ user, onClose, onSet }: { user: OverviewUser; onClose(): void; onSet(password: string): void }) {
  const [password, setPassword] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    onSet(password);
  }
  return (
    <Dialog title="Reset password" narrow onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>Set a new password for {user.username}. Their other sessions end now.</p>
        <label className="field">New password
          <input type="password" value={password} maxLength={200} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <p className="caption muted">At least 8 characters.</p>
        <div className="row">
          <button type="submit" className="primary" disabled={password.length < 8}>Set password</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
