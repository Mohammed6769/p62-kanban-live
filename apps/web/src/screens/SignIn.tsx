import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, type Api } from '../lib/api.ts';
import { navigate, usePath } from '../lib/route.ts';
import type { User } from '../lib/types.ts';
import { Banner, ErrorBlock } from '../components/ui.tsx';
import { Link } from '../components/Link.tsx';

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

function Panel({ title, online, children }: { title: string; online: boolean; children: ReactNode }) {
  return (
    <main className="page centered">
      <div className="panel sign-in stack">
        <h1>{title}</h1>
        {!online && <Banner tone="warning" icon="offline">Offline. Connect to sign in.</Banner>}
        {children}
      </div>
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
    <Panel title="Sign in" online={online}>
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
    </Panel>
  );
}

export function AcceptInvite({ api, token, onSignedIn }: { api: Api; token: string; onSignedIn: OnSignedIn }) {
  const online = useBrowserOnline();
  const [password, setPassword] = useState('');
  const { busy, failure, submit } = useSubmit(async () => onSignedIn(await api('POST', '/api/invites/accept', { token, password })));
  const invalid = failure instanceof ApiError && failure.status === 401;
  return (
    <Panel title="Accept invite" online={online}>
      {failure !== null && (invalid
        ? (
          <>
            <ErrorBlock message={failure.message} />
            <Link to="/sign-in" className="button">Go to sign in</Link>
          </>
        )
        : <ErrorBlock message="Could not set the password." onRetry={() => void submit()} />)}
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <label className="field">New password
          <input type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <span id="accept-why" className="sr-only">{password ? '' : 'Enter a password to continue.'}</span>
        <button type="submit" className="primary" aria-describedby="accept-why" disabled={!password || busy || !online}>
          {busy ? 'Setting password…' : 'Set password and sign in'}
        </button>
      </form>
    </Panel>
  );
}
