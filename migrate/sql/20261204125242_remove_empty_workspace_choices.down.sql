BEGIN;

-- Organizations and organizational units without a choice of visible
-- workspaces get an empty one, which shows all workspaces of an organization
-- and lets an organizational unit follow its organization.
UPDATE container
SET payload = jsonb_set(payload, '{visibleWorkspaces}', '[]'::jsonb)
WHERE payload->>'type' IN ('organization', 'organizational_unit')
    AND NOT payload ? 'visibleWorkspaces';

COMMIT;
