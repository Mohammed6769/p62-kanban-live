ALTER TABLE users ADD site_admin boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD deleted_at timestamptz;
ALTER TABLE boards ADD deleted_at timestamptz;
