ALTER TABLE boards ADD slug text UNIQUE;
UPDATE boards SET name = 'Demo Fleet', slug = 'demo-fleet';

ALTER TABLE columns DROP CONSTRAINT columns_kind_check;
ALTER TABLE columns ADD CONSTRAINT columns_kind_check CHECK (kind IN ('ready', 'reserved', 'delivered', 'done'));

CREATE TABLE members (
  board_id  uuid NOT NULL REFERENCES boards,
  user_id   uuid NOT NULL REFERENCES users,
  role      text NOT NULL CHECK (role IN ('coordinator', 'member', 'guest')),
  joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (board_id, user_id)
);
CREATE INDEX members_user ON members (user_id, joined_at);
INSERT INTO members (board_id, user_id, role) SELECT b.id, u.id, u.role FROM boards b, users u ORDER BY u.created_at;

ALTER TABLE invites ADD board_id uuid REFERENCES boards;
ALTER TABLE invites ADD role text CHECK (role IN ('coordinator', 'member', 'guest'));
UPDATE invites i SET board_id = (SELECT id FROM boards LIMIT 1), role = (SELECT u.role FROM users u WHERE u.id = i.user_id);
ALTER TABLE invites ALTER board_id SET NOT NULL;
ALTER TABLE invites ALTER role SET NOT NULL;

ALTER TABLE users DROP COLUMN role;
