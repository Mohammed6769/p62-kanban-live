import type { OverviewUser } from './types.ts';

export function passwordLabel(user: Pick<OverviewUser, 'active' | 'passwordStatus'>): string {
  if (!user.active) return 'Account deleted';
  return user.passwordStatus === 'hashed' ? 'Hashed (scrypt)' : 'Not set (invite pending)';
}
