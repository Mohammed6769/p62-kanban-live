import type { Api } from '../lib/api.ts';
import type { User } from '../lib/types.ts';
import { Link } from '../components/Link.tsx';
import { SiteAdmin } from '../components/SiteAdmin.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

export function SitePage({ api, user }: { api: Api; user: User }) {
  return (
    <main className="page">
      <div className="admin">
        <header className="topbar">
          <Link to="/workspaces" className="button">Boards</Link>
          <h1>Site administration</h1>
          <ThemeToggle />
        </header>
        <SiteAdmin api={api} selfId={user.id} />
      </div>
    </main>
  );
}
