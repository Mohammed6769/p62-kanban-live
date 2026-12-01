import { cardsIn, stepAnchor } from '../lib/order.ts';
import { moveTargets } from '../lib/permissions.ts';
import { matches, noFilters, type Filters } from '../lib/filters.ts';
import type { Card } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { Popover } from './ui.tsx';

export function MoveMenu({ card, filters = noFilters }: { card: Card; filters?: Filters }) {
  const { me, board, online, move } = useWorkspace();
  if (!board) return null;
  const all = Object.values(board.cards);
  const visible = cardsIn(all, card.columnId)
    .filter((c) => c.id === card.id || matches(c, filters, { userId: me.id, columns: board.columns, now: new Date() }))
    .map((c) => c.id);
  return (
    <Popover label="Move to" trigger="Move to…" disabled={!online} reason="Connect to move cards.">
      {(close) => (
        <div className="stack">
          {moveTargets(me.role, card, board.columns).map((column) => (
            <button key={column.id} type="button" onClick={() => {
              close();
              move(card, column.id, cardsIn(all, column.id).at(-1)?.id ?? null);
            }}>{column.name}</button>
          ))}
          {(['up', 'down'] as const).map((step) => {
            const anchor = stepAnchor(visible, card.id, step);
            return (
              <button key={step} type="button" disabled={!anchor}
                onClick={() => { close(); move(card, card.columnId, anchor!.afterCardId); }}>
                {step === 'up' ? 'Move up' : 'Move down'}
              </button>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
