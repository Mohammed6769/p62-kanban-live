CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL,
  email         text,
  role          text NOT NULL CHECK (role IN ('coordinator', 'member', 'guest')),
  password_hash text,                      -- null until the invite is accepted
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users,
  expires_at timestamptz NOT NULL
);

CREATE TABLE invites (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE TABLE boards (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name     text NOT NULL,
  last_seq bigint NOT NULL DEFAULT 0       -- row lock on the board orders all writes
);

-- Ordering keys are fractional index strings and must compare bytewise: COLLATE "C".
CREATE TABLE columns (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id     uuid NOT NULL REFERENCES boards,
  name         text NOT NULL,
  kind         text CHECK (kind IN ('ready', 'reserved', 'delivered')),
  position_key text COLLATE "C" NOT NULL,
  UNIQUE (board_id, position_key),
  UNIQUE (board_id, kind)
);

CREATE TABLE cards (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id     uuid NOT NULL REFERENCES boards,
  column_id    uuid NOT NULL REFERENCES columns,
  title        text NOT NULL,
  description  text NOT NULL DEFAULT '',
  assignee_id  uuid REFERENCES users,
  due_date     date,
  labels       text[] NOT NULL DEFAULT '{}'
               CHECK (labels <@ ARRAY['Urgent', 'Leasing', 'Fără RAR', 'Export']),
  position_key text COLLATE "C" NOT NULL,
  version      integer NOT NULL DEFAULT 1,
  delivered_at timestamptz,
  archived_at  timestamptz
);
CREATE UNIQUE INDEX cards_position_key ON cards (column_id, position_key) WHERE archived_at IS NULL;

CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id    uuid NOT NULL REFERENCES cards ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE mentions (
  comment_id uuid NOT NULL REFERENCES comments ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users,
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users,
  card_id    uuid NOT NULL REFERENCES cards ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('mention', 'reserved', 'due_soon')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  read_at    timestamptz
);
CREATE INDEX notifications_user ON notifications (user_id, created_at);

-- One due-soon notification per card and due date.
CREATE TABLE due_notices (
  card_id  uuid NOT NULL REFERENCES cards ON DELETE CASCADE,
  due_date date NOT NULL,
  PRIMARY KEY (card_id, due_date)
);

-- card_id has no foreign key on purpose: history outlives a deleted card.
CREATE TABLE event_log (
  board_id uuid NOT NULL REFERENCES boards,
  seq      bigint NOT NULL,
  type     text NOT NULL,
  card_id  uuid,
  actor_id uuid REFERENCES users,          -- null for scheduled jobs
  data     jsonb NOT NULL,
  at       timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (board_id, seq)
);
CREATE INDEX event_log_card ON event_log (card_id, seq);

CREATE FUNCTION event_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'event_log is append-only';
END $$;
CREATE TRIGGER event_log_no_change BEFORE UPDATE OR DELETE ON event_log
  FOR EACH ROW EXECUTE FUNCTION event_log_append_only();
CREATE TRIGGER event_log_no_truncate BEFORE TRUNCATE ON event_log
  FOR EACH STATEMENT EXECUTE FUNCTION event_log_append_only();

WITH board AS (INSERT INTO boards (name) VALUES ('P62') RETURNING id)
INSERT INTO columns (board_id, name, kind, position_key)
SELECT board.id, c.name, c.kind, c.position_key FROM board, (VALUES
  ('De verificat / Achiziție', NULL, 'a0'),
  ('În pregătire / Service & Acte', NULL, 'a1'),
  ('Gata de vânzare', 'ready', 'a2'),
  ('Rezervat / Negociere', 'reserved', 'a3'),
  ('Vândut & Livrat', 'delivered', 'a4')
) AS c (name, kind, position_key);
