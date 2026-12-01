import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Card } from '../lib/types.ts';

export type Drop = { columnId: string; index: number };
export type Drag = { card: Card; x: number; y: number; drop: Drop | null };

const THRESHOLD = 6;
const EDGE = 48;

function dropAt(x: number, y: number, cardId: string): Drop | null {
  const column = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-column-id]');
  if (!column) return null;
  const others = [...column.querySelectorAll<HTMLElement>('[data-card-id]')].filter((e) => e.dataset.cardId !== cardId);
  const index = others.filter((e) => {
    const box = e.getBoundingClientRect();
    return box.top + box.height / 2 < y;
  }).length;
  return { columnId: column.dataset.columnId!, index };
}

export function useDrag(onDrop: (card: Card, drop: Drop) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<() => void>(undefined);
  const latest = useRef(onDrop);
  latest.current = onDrop;
  useEffect(() => () => stop.current?.(), []);

  function start(event: ReactPointerEvent, card: Card) {
    const target = event.target as Element;
    const handle = target.closest('.drag-handle');
    if (event.button !== 0 || (event.pointerType !== 'mouse' && !handle)) return;
    if (!handle && target.closest('button:not(.card-title), [popover]')) return;
    stop.current?.();
    const from = { x: event.clientX, y: event.clientY };
    let active = false;

    const move = (e: PointerEvent) => {
      if (!active && Math.hypot(e.clientX - from.x, e.clientY - from.y) < THRESHOLD) return;
      active = true;
      const board = document.querySelector<HTMLElement>('.board');
      if (board) {
        const box = board.getBoundingClientRect();
        if (e.clientX > box.right - EDGE) board.scrollLeft += EDGE / 2;
        else if (e.clientX < box.left + EDGE) board.scrollLeft -= EDGE / 2;
      }
      setDrag({ card, x: e.clientX, y: e.clientY, drop: dropAt(e.clientX, e.clientY, card.id) });
    };
    const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
    const end = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', end);
      removeEventListener('keydown', escape);
      if (active) {
        addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => removeEventListener('click', swallow, { capture: true }));
      }
      stop.current = undefined;
      setDrag(null);
    };
    const up = (e: PointerEvent) => {
      const drop = active ? dropAt(e.clientX, e.clientY, card.id) : null;
      end();
      if (drop) latest.current(card, drop);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); };

    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', end);
    addEventListener('keydown', escape);
    stop.current = end;
  }

  return { drag, start };
}
