BEGIN;

-- Links that let an MCP client upload one image file. The link itself is the
-- credential, since the program that sends the file may not hold the access
-- token of the MCP connection. Like writes, an upload records the personal
-- access token (token_id) or the OAuth client (client_id) it was requested
-- with.
CREATE TABLE mcp_upload (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES "user" (guid) ON DELETE CASCADE,
    token_id uuid REFERENCES mcp_token (id) ON DELETE SET NULL,
    client_id text CHECK (btrim(client_id) <> ''),

    secret_hash bytea NOT NULL UNIQUE
        CHECK (octet_length(secret_hash) = 32),
    object_key uuid NOT NULL DEFAULT gen_random_uuid(),

    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
    used_at timestamptz,

    CHECK (expires_at > created_at),
    CHECK (used_at IS NULL OR used_at >= created_at)
);

CREATE INDEX mcp_upload_user_id_idx ON mcp_upload (user_id);

COMMIT;
