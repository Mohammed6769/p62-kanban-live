ALTER TABLE users ADD display_name text;
ALTER TABLE invites ADD created_by uuid REFERENCES users;

CREATE TABLE labels (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES boards,
  name     text NOT NULL,
  color    text NOT NULL CHECK (color IN ('red', 'blue', 'amber', 'green', 'purple', 'teal', 'pink', 'gray')),
  ordinal  bigint GENERATED ALWAYS AS IDENTITY
);
CREATE UNIQUE INDEX labels_name_key ON labels (board_id, lower(name));

INSERT INTO labels (board_id, name, color)
SELECT boards.id, l.name, l.color
FROM boards, (VALUES (1, 'Urgent', 'red'), (2, 'Leasing', 'blue'), (3, 'Fără RAR', 'amber'), (4, 'Export', 'green'))
  AS l (n, name, color)
ORDER BY l.n;

ALTER TABLE cards DROP CONSTRAINT cards_labels_check;
UPDATE cards SET labels = ARRAY(
  SELECT l.id::text FROM labels l WHERE l.name = ANY (cards.labels) ORDER BY l.ordinal);
