BEGIN;

UPDATE container_relation
SET predicate = 'is-available-in'
WHERE predicate = 'is-provided-by';

UPDATE mcp_write_event
SET predicate = 'is-available-in'
WHERE predicate = 'is-provided-by';

COMMIT;
