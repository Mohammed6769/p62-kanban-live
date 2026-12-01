import type { ReactNode } from 'react';
import { navigate } from '../lib/route.ts';

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a href={to} className={className} onClick={(e) => {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      navigate(to);
    }}>
      {children}
    </a>
  );
}
