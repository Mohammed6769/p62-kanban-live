import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, messageOf, type Api } from '../lib/api.ts';
import { navigate, usePath } from '../lib/route.ts';
import type { User } from '../lib/types.ts';
import { Banner, ErrorBlock } from '../components/ui.tsx';
import { Link } from '../components/Link.tsx';
import { AuthShowcase } from '../components/AuthShowcase.tsx';

type OnSignedIn = (session: { token: string; user: User }) => void;

function useBrowserOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener('online', update);
    addEventListener('offline', update);
    return () => {
      removeEventListener('online', update);
      removeEventListener('offline', update);
    };
  }, []);
  return online;
}

function useSubmit(send: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      await send();
    } catch (error) {
      setFailure(error);
      setBusy(false);
    }
  };
  return { busy, failure, submit };
}

function Panel({ title, subtitle, online, children }: { title: string; subtitle: string; online: boolean; children: ReactNode }) {
  return (
    <main className="auth">
      <AuthShowcase />
      <section className="auth-side">
        <div className="auth-form stack">
          <header className="stack">
            <h1>{title}</h1>
            <p className="muted">{subtitle}</p>
          </header>
          {!online && <Banner tone="warning" icon="offline">Offline. Connect to sign in.</Banner>}
          {children}
        </div>
      </section>
    </main>
  );
}

export function SignIn({ api, notice, onSignedIn }: { api: Api; notice: string; onSignedIn: OnSignedIn }) {
  const online = useBrowserOnline();
  const path = usePath();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const { busy, failure, submit } = useSubmit(async () => onSignedIn(await api('POST', '/api/auth/login', { login, password })));
  const wrong = failure instanceof ApiError && failure.status === 401;
  useEffect(() => { if (path !== '/sign-in') history.replaceState(null, '', '/sign-in'); }, [path]);
  const ready = !!login && !!password;
  return (
    <Panel title="Sign in" subtitle="Welcome back. Pick up your board where you left it." online={online}>
      {notice && !failure && <Banner tone="info" icon="alert">{notice}</Banner>}
      {failure !== null && (wrong
        ? <ErrorBlock message={failure.message} />
        : <ErrorBlock message="Could not sign in." onRetry={() => void submit()} />)}
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <label className="field">Username or email
          <input value={login} autoComplete="username" autoCapitalize="none" onChange={(e) => setLogin(e.target.value)} />
        </label>
        <label className="field">Password
          <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <span id="sign-in-why" className="sr-only">{ready ? '' : 'Fill in both fields to sign in.'}</span>
        <button type="submit" className="primary" aria-describedby="sign-in-why" disabled={!ready || busy || !online}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p>New here? <Link to="/sign-up">Create an account</Link></p>
    </Panel>
  );
}

const MIN_PASSWORD = 8;
const refused = (failure: unknown) => failure instanceof ApiError && failure.status === 400;

export function SignUp({ api, onSignedIn }: { api: Api; onSignedIn: OnSignedIn }) {
  const online = useBrowserOnline();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [createWorkspace, setCreateWorkspace] = useState(true);
  const [workspaceName, setWorkspaceName] = useState('');
  const chosen = workspaceName.trim();
  const { busy, failure, submit } = useSubmit(async () => onSignedIn(await api('POST', '/api/auth/signup', {
    username, displayName, password, createWorkspace, ...(createWorkspace && chosen && { workspaceName: chosen }),
  })));
  const ready = !!username && !!displayName.trim() && password.length >= MIN_PASSWORD && (!createWorkspace || chosen.length !== 1);
  return (
    <Panel title="Sign up" subtitle="Create your account. A workspace of your own is optional." online={online}>
      {failure !== null && (refused(failure)
        ? <ErrorBlock message={messageOf(failure)} />
        : <ErrorBlock message="Could not sign up." onRetry={() => void submit()} />)}
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <label className="field">Username
          <input value={username} maxLength={50} autoComplete="username" autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="field">Display name
          <input value={displayName} maxLength={100} autoComplete="name" onChange={(e) => setDisplayName(e.target.value)} />
        </label>
        <label className="field">Password
          <input type="password" value={password} maxLength={200} autoComplete="new-password" aria-describedby="sign-up-why"
            onChange={(e) => setPassword(e.target.value)} />
        </label>
        <p id="sign-up-why" className={`caption ${password && password.length < MIN_PASSWORD ? 'invalid' : 'muted'}`} aria-live="polite">Fill in every field. The password needs at least {MIN_PASSWORD} characters.</p>
        <fieldset className="choice">
          <legend>Workspace</legend>
          <label className="check"><input type="radio" name="start" checked={createWorkspace} onChange={() => setCreateWorkspace(true)} />Create a new Kanban workspace</label>
          <label className="check"><input type="radio" name="start" checked={!createWorkspace} onChange={() => setCreateWorkspace(false)} />Just create my account, I will join with an invite code</label>
        </fieldset>
        {createWorkspace && (
          <label className="field">Workspace name (optional)
            <input value={workspaceName} maxLength={60} onChange={(e) => setWorkspaceName(e.target.value)} />
          </label>
        )}
        <button type="submit" className="primary" disabled={!ready || busy || !online}>{busy ? 'Signing up…' : 'Sign up'}</button>
      </form>
      <p>Already have an account? <Link to="/sign-in">Sign in</Link></p>
    </Panel>
  );
}

export function AcceptInvite({ api, token, onSignedIn }: { api: Api; token: string; onSignedIn: OnSignedIn }) {
  const online = useBrowserOnline();
  const [password, setPassword] = useState('');
  const { busy, failure, submit } = useSubmit(async () => onSignedIn(await api('POST', '/api/invites/accept', { token, password })));
  const invalid = failure instanceof ApiError && failure.status === 401;
  return (
    <Panel title="Accept invite" subtitle="Choose a password to join the board." online={online}>
      {failure !== null && (invalid
        ? (
          <>
            <ErrorBlock message={failure.message} />
            <Link to="/sign-in" className="button">Go to sign in</Link>
          </>
        )
        : refused(failure) ? <ErrorBlock message={messageOf(failure)} />
          : <ErrorBlock message="Could not set the password." onRetry={() => void submit()} />)}
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <label className="field">New password
          <input type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <p id="accept-why" className="caption muted">The password needs at least {MIN_PASSWORD} characters. Already have an account? Enter your current password.</p>
        <button type="submit" className="primary" aria-describedby="accept-why" disabled={password.length < MIN_PASSWORD || busy || !online}>
          {busy ? 'Setting password…' : 'Set password and sign in'}
        </button>
      </form>
    </Panel>
  );
}
