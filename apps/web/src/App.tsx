import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, createApi, messageOf } from './lib/api.ts';
import { navigate, usePath } from './lib/route.ts';
import type { User } from './lib/types.ts';
import { ErrorBlock } from './components/ui.tsx';
import { AcceptInvite, SignIn, SignUp } from './screens/SignIn.tsx';
import { Board } from './screens/Board.tsx';
import { Archived } from './screens/Archived.tsx';
import { Admin } from './screens/Admin.tsx';
import { Hub } from './screens/Hub.tsx';
import { SitePage } from './screens/SitePage.tsx';
import { CardDetail } from './screens/CardDetail.tsx';
import { WorkspaceProvider } from './workspace.tsx';

const TOKEN = 'p62.token';
const WORKSPACE = 'p62.workspace';
type Session = { token: string; user: User };

export function App() {
  const path = usePath();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN));
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const workspaceRef = useRef(localStorage.getItem(WORKSPACE));

  const forget = useCallback((message: string) => {
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(WORKSPACE);
    workspaceRef.current = null;
    tokenRef.current = null;
    setToken(null);
    setSession(null);
    setNotice(message);
  }, []);
  const ended = useCallback(() => forget('Sign in again.'), [forget]);
  const api = useMemo(() => createApi(() => tokenRef.current, ended, () => workspaceRef.current), [ended]);

  const remember = useCallback((boardId: string | null) => {
    if (boardId) localStorage.setItem(WORKSPACE, boardId);
    else localStorage.removeItem(WORKSPACE);
    workspaceRef.current = boardId;
  }, []);

  const signedIn = useCallback((next: Session, to = '/') => {
    localStorage.setItem(TOKEN, next.token);
    remember(next.user.boardId);
    tokenRef.current = next.token;
    setToken(next.token);
    setSession(next);
    setNotice('');
    navigate(next.user.boardId ? to : '/workspaces');
  }, [remember]);

  const switchWorkspace = useCallback((boardId: string) => {
    remember(boardId);
    setSession(null);
    navigate('/');
  }, [remember]);

  const signedInToHub = useCallback((next: Session) => signedIn(next, '/workspaces'), [signedIn]);

  const signOut = useCallback(() => {
    const leaving = tokenRef.current;
    forget('');
    navigate('/sign-in');
    if (leaving) void createApi(() => leaving, () => {})('POST', '/api/auth/logout').catch(() => {});
  }, [forget]);

  useEffect(() => {
    if (!token || session) return;
    setFailure('');
    api<{ user: User }>('GET', '/api/me')
      .then(({ user }) => setSession({ token, user }))
      .catch((error) => {
        if (error instanceof ApiError && error.status === 403 && workspaceRef.current) {
          localStorage.removeItem(WORKSPACE);
          workspaceRef.current = null;
          setAttempt((n) => n + 1);
        } else if (!(error instanceof ApiError && error.status === 401)) setFailure(messageOf(error));
      });
  }, [api, token, session, attempt]);

  const invite = /^\/invite\/([^/]+)$/.exec(path)?.[1];
  if (invite) return <AcceptInvite api={api} token={invite} onSignedIn={signedIn} />;
  if (!token && path === '/sign-up') return <SignUp api={api} onSignedIn={signedIn} />;
  if (!token) return <SignIn api={api} notice={notice} onSignedIn={signedInToHub} />;
  if (!session) {
    return (
      <main className="page">
        {failure
          ? <ErrorBlock message="Could not load the Board." detail={failure} onRetry={() => setAttempt((n) => n + 1)} />
          : <div className="skeleton" role="status" aria-label="Loading" />}
      </main>
    );
  }
  if (path === '/admin' && session.user.siteAdmin && !session.user.boardId) return <SitePage api={api} user={session.user} />;
  if (path === '/workspaces' || path === '/accept-invite' || !session.user.boardId) {
    return <Hub api={api} user={session.user} onOpen={switchWorkspace} signOut={signOut} />;
  }
  return (
    <WorkspaceProvider key={`${session.token}:${session.user.boardId}`} api={api} token={session.token} user={session.user}
      onSessionEnded={ended} signOut={signOut} onSwitch={switchWorkspace}>
      <Screen path={path} />
    </WorkspaceProvider>
  );
}

function Screen({ path }: { path: string }) {
  if (path === '/admin') return <Admin />;
  const archived = /^\/archived(?:\/([^/]+))?$/.exec(path);
  const cardId = archived ? archived[1] : /^\/cards\/([^/]+)$/.exec(path)?.[1];
  return (
    <>
      {archived ? <Archived /> : <Board />}
      {cardId && <CardDetail key={cardId} cardId={cardId} onClose={() => navigate(archived ? '/archived' : '/')} />}
    </>
  );
}
