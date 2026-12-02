export type Role = 'coordinator' | 'member' | 'guest';
export type User = { id: string; username: string; displayName: string; email?: string | null; role: Role; boardId: string };
export type WorkspaceInfo = { id: string; name: string; slug: string | null; role: Role };
export type ColumnKind = 'ready' | 'reserved' | 'delivered' | 'done' | null;
export type Column = { id: string; name: string; kind: ColumnKind; position: string };
export const LABEL_COLORS = ['red', 'blue', 'amber', 'green', 'purple', 'teal', 'pink', 'gray'] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];
export type Label = { id: string; name: string; color: LabelColor };
export type CardFields = {
  title: string; description: string; assigneeId: string | null; dueDate: string | null; labels: string[];
};
export type Card = CardFields & {
  id: string; columnId: string; position: string; version: number;
  archivedAt: string | null; deliveredAt: string | null;
};
export type Comment = {
  id: string; cardId: string; author: { id: string; username: string }; body: string; mentions: string[]; createdAt: string;
};
export type BoardEvent = {
  seq: number; type: string; cardId: string | null;
  actor: { id: string; username: string } | null; at: string; data: any;
};
export type Notification = {
  id: string; type: 'mention' | 'reserved' | 'due_soon'; cardId: string; createdAt: string; readAt: string | null;
};
export type Present = { id: string; username: string; displayName: string; role: Role; cardIds: string[] };
export type Snapshot = { board: { id: string; name: string; lastSeq: number }; columns: Column[]; cards: Card[]; labels: Label[] };
export type CardDetails = { card: Card; comments: Comment[]; history: BoardEvent[] };
