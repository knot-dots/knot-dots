BEGIN;

-- An empty choice of visible workspaces used to show all workspaces of an
-- organization, and an organizational unit with an empty choice followed its
-- organization. Now an empty choice shows none: the schema of an organization
-- holds the workspaces it shows by default, and an organizational unit without
-- a choice follows its organization. Removing the empty choices keeps what
-- they showed.
UPDATE container
SET payload = payload - 'visibleWorkspaces'
WHERE payload->>'type' IN ('organization', 'organizational_unit')
    AND payload->'visibleWorkspaces' = '[]'::jsonb;

COMMIT;
