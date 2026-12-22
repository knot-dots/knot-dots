BEGIN;

-- Dashboards refer to indicators directly again. A card shows the indicator of
-- its indicator card, or the lead indicator of its indicator list, and keeps
-- its settings. What only lists know is left out: a table turns into a stat,
-- and the choice to highlight the lead goes. Where two cards would show the
-- same indicator, the first one stays. Cards of objects that are gone are left
-- out.

UPDATE container revision
SET payload = jsonb_set(revision.payload, '{item}', (
    SELECT coalesce(jsonb_agg(
        (item - 'object' - 'showLead')
            || jsonb_build_object('indicator', indicator)
            || CASE item->>'view' WHEN 'table' THEN '{"view": "stat"}'::jsonb ELSE '{}' END
        ORDER BY position
    ), '[]')
    FROM (
        SELECT
            item,
            position,
            indicator,
            row_number() OVER (PARTITION BY indicator ORDER BY position) AS occurrence
        FROM (
            SELECT
                i.item,
                i.position,
                CASE shown.payload->>'type'
                    WHEN 'indicator_card' THEN shown.payload->'indicator'
                    WHEN 'indicator_list' THEN shown.payload->'item'->0
                END AS indicator
            FROM jsonb_array_elements(revision.payload->'item') WITH ORDINALITY AS i(item, position)
            LEFT JOIN container shown
                ON shown.guid::text = i.item->>'object' AND shown.valid_currently
        ) resolved
        WHERE indicator IS NOT NULL
    ) numbered
    WHERE occurrence = 1
))
WHERE revision.payload->>'type' = 'indicator_dashboard'
    AND jsonb_typeof(revision.payload->'item') = 'array';

-- Indicator cards and lists are unknown before, so they go with their
-- sections, the sections of these and so on, and with their relations and
-- grants. Their users go with their revisions. So do the figures of lists,
-- also those removed from their list.

CREATE TEMPORARY TABLE removed ON COMMIT DROP AS
WITH RECURSIVE removed_guid(guid) AS (
    SELECT guid
    FROM container
    WHERE payload->>'type' IN ('indicator_card', 'indicator_list', 'indicator_list_figures')
    UNION
    SELECT section.subject
    FROM container_relation section
    JOIN removed_guid ON removed_guid.guid = section.object
    WHERE section.predicate = 'is-section-of'
)
SELECT guid
FROM removed_guid;

DELETE FROM container_relation
WHERE subject IN (SELECT guid FROM removed)
    OR object IN (SELECT guid FROM removed);

DELETE FROM container_grant
WHERE object IN (SELECT guid FROM removed);

DELETE FROM container
WHERE guid IN (SELECT guid FROM removed);

COMMIT;
