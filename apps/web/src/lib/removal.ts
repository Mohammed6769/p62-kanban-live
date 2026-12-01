import type { Card } from './types.ts';

export type Removal = { kind: 'archive' | 'delete'; version: number };

/** Keeps the version the user saw, so a later change by someone else is a conflict. */
export const confirmRemoval = (kind: Removal['kind'], card: Card): Removal => ({ kind, version: card.version });

export const removalRequest = ({ kind, version }: Removal, cardId: string): [string, string, { version: number }] =>
  kind === 'archive'
    ? ['POST', `/api/cards/${cardId}/archive`, { version }]
    : ['DELETE', `/api/cards/${cardId}`, { version }];
