import type pg from 'pg';
import { z } from 'zod';
import * as cards from './cards.ts';
import * as columns from './columns.ts';
import { addComment, commentSchema } from './comments.ts';
import { AppError } from './errors.ts';
import * as labels from './labels.ts';
import { markAllRead, markRead, readSchema } from './notifications.ts';
import { requireWriter, type User } from './permissions.ts';
import { parse } from './validate.ts';
import { userWrite, type Published, type Write } from './write.ts';

type Action = (pool: pg.Pool, user: User, input: unknown) => Promise<{ result: unknown; published: Published }>;

function action<S extends z.ZodType>(schema: S, run: (write: Write, user: User, input: z.infer<S>) => Promise<unknown>): Action {
  return async (pool, user, input) => {
    requireWriter(user);
    const parsed = parse(schema, input);
    return userWrite(pool, user.id, (write, current) => run(write, current, parsed));
  };
}

const actions = new Map<string, Action>(Object.entries({
  'card.create': action(cards.createSchema, cards.createCard),
  'card.update': action(cards.updateSchema, cards.updateCard),
  'card.move': action(cards.moveSchema, cards.moveCard),
  'card.archive': action(cards.versionSchema, cards.archiveCard),
  'card.restore': action(cards.versionSchema, cards.restoreCard),
  'card.delete': action(cards.versionSchema, cards.deleteCard),
  'comment.add': action(commentSchema, addComment),
  'column.create': action(columns.createColumnSchema, columns.createColumn),
  'column.rename': action(columns.renameColumnSchema, columns.renameColumn),
  'column.move': action(columns.moveColumnSchema, columns.moveColumn),
  'column.delete': action(columns.deleteColumnSchema, columns.deleteColumn),
  'label.create': action(labels.createLabelSchema, labels.createLabel),
  'label.update': action(labels.updateLabelSchema, labels.updateLabel),
  'label.delete': action(labels.deleteLabelSchema, labels.deleteLabel),
  'notification.read': action(readSchema, markRead),
  'notification.readAll': action(z.object({}), markAllRead),
}));

export function findAction(type: unknown): Action {
  const found = typeof type === 'string' ? actions.get(type) : undefined;
  if (!found) throw new AppError('invalid', 'Unknown message type.');
  return found;
}
