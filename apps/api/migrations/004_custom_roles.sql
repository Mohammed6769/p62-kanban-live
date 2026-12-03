CREATE TABLE workspace_roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id    uuid NOT NULL REFERENCES boards ON DELETE CASCADE,
  name        text NOT NULL,
  color       text NOT NULL CHECK (color IN ('red', 'blue', 'amber', 'green', 'purple', 'teal', 'pink', 'gray')),
  permissions jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX workspace_roles_name ON workspace_roles (board_id, lower(name));

ALTER TABLE members ADD custom_role_id uuid REFERENCES workspace_roles ON DELETE SET NULL;
