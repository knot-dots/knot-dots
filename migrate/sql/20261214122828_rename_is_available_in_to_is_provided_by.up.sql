BEGIN;

-- A template that a program or measure offers for the objects created there
-- belongs to it: it is deleted and copied along with it. is-provided-by says
-- so, unlike is-available-in, which also fits a template included from
-- elsewhere. All revisions of the relation are renamed, and so are the
-- relation changes MCP clients made.
UPDATE container_relation
SET predicate = 'is-provided-by'
WHERE predicate = 'is-available-in';

UPDATE mcp_write_event
SET predicate = 'is-provided-by'
WHERE predicate = 'is-available-in';

COMMIT;
