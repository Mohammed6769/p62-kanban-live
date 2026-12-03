export type Role = 'coordinator' | 'member' | 'guest';
export const LABEL_COLORS = ['red', 'blue', 'amber', 'green', 'purple', 'teal', 'pink', 'gray'] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];
export const PERMISSIONS = [
  'can_create_cards', 'can_move_cards', 'can_edit_cards', 'can_delete_or_archive_cards',
  'can_manage_labels', 'can_manage_columns', 'can_comment', 'can_invite',
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Permissions = Record<Permission, boolean>;
export type CustomRole = { id: string; name: string; color: LabelColor };
export type User = {
  id: string; username: string; displayName: string; email?: string | null; avatarUrl?: string | null; role: Role; boardId: string | null;
  siteAdmin?: boolean; permissions?: Permissions; customRole?: CustomRole | null;
};
export type WorkspaceRole = { id: string; name: string; color: LabelColor; permissions: Permissions; memberCount: number };
export type WorkspaceInfo = {
  id: string; name: string; slug: string | null; role: Role; cardCount: number; memberCount: number; joinCode?: string;
};
export type ColumnKind = 'ready' | 'reserved' | 'delivered' | 'done' | null;
export type Column = { id: string; name: string; kind: ColumnKind; position: string };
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
export type OverviewUser = {
  id: string; username: string; displayName: string; email: string | null; siteAdmin: boolean; active: boolean;
  passwordStatus: 'hashed' | 'not_set'; workspaces: { id: string; name: string; role: Role; customRole: string | null }[];
};
export type Overview = {
  users: OverviewUser[];
  workspaces: { id: string; name: string; slug: string | null; memberCount: number; cardCount: number }[];
  invites: { userId: string; username: string; workspaceId: string; workspaceName: string; role: Role; createdBy: string | null; expiresAt: string }[];
};
export type AssignableRole = { id: string; name: string; color: LabelColor };
export type Present = { id: string; username: string; displayName: string; role: Role; cardIds: string[] };
export type Snapshot = { board: { id: string; name: string; lastSeq: number }; columns: Column[]; cards: Card[]; labels: Label[] };
export type CardDetails = { card: Card; comments: Comment[]; history: BoardEvent[] };
