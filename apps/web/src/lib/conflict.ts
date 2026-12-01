import { FIELDS, same, type Choices, type Field } from './drafts.ts';
import type { BoardEvent, CardFields } from './types.ts';

export const differingFields = (values: CardFields, server: CardFields): Field[] =>
  FIELDS.filter((f) => !same(values[f], server[f]));

export const changedSides = (base: CardFields, values: CardFields, server: CardFields, field: Field) => ({
  draft: !same(base[field], values[field]),
  server: !same(base[field], server[field]),
});

export function resolve(values: CardFields, server: CardFields, choices: Choices) {
  const fields = differingFields(values, server);
  const changes: Record<string, unknown> = {};
  for (const field of fields) {
    const choice = choices[field];
    if (choice?.keep === 'mine') changes[field] = values[field];
    if (choice?.keep === 'merged' && !same(choice.value, server[field])) changes[field] = choice.value;
  }
  return { complete: fields.every((f) => choices[f]), changes: changes as Partial<CardFields> };
}

export const lastChange = (history: BoardEvent[], field: Field) =>
  history.findLast((e) => e.type === 'card.updated' && field in (e.data.changes ?? {}));
