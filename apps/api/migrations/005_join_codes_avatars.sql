ALTER TABLE boards ADD join_code text;
UPDATE boards b SET join_code = 'KRO-' || upper(substr(md5(b.id::text), 1, 4));
CREATE UNIQUE INDEX boards_join_code ON boards (join_code);
ALTER TABLE boards ALTER join_code SET NOT NULL;
ALTER TABLE users ADD avatar_url text;
