BEGIN;

-- Turns the data series of cards back into the choice of data that shows them,
-- or all data for series that no choice stands for. Cards of indicator lists
-- are removed, since cards show single indicators only; so are the settings
-- that came with them.

CREATE FUNCTION pg_temp.data_of(series jsonb) RETURNS text
    LANGUAGE sql IMMUTABLE AS
$$
SELECT CASE
    WHEN series @> '["actual"]' AND series <@ '["actual"]' THEN 'actual'
    WHEN series @> '["actual", "objective"]' AND series <@ '["actual", "objective"]'
        THEN 'goal_setting'
    WHEN series @> '["objective", "effects"]' AND series <@ '["objective", "effects"]'
        THEN 'implementation_planning'
    ELSE 'all'
END
$$;

UPDATE container
SET payload = jsonb_set(payload, '{item}', (
    SELECT coalesce(jsonb_agg(
        (item - 'id' - 'series' - 'fitHeight' - 'showLead' - 'indicatorList')
            || jsonb_build_object('data', pg_temp.data_of(coalesce(item->'series', '[]')))
            || CASE WHEN item->>'view' = 'table' THEN '{"view": "chart"}'::jsonb ELSE '{}' END
        ORDER BY position
    ), '[]')
    FROM jsonb_array_elements(payload->'item') WITH ORDINALITY AS i(item, position)
    WHERE item ? 'indicator'
))
WHERE payload->>'type' = 'indicator_dashboard'
    AND jsonb_typeof(payload->'item') = 'array';

COMMIT;
