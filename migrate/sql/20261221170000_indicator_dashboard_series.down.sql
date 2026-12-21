BEGIN;

-- Turns the data series of cards back into the choice of data that shows them,
-- or all data for series that no choice stands for. Whether a card fits the
-- height of its row came later, without a migration, and is unknown before as
-- well.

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
        (item - 'series' - 'fitHeight')
            || jsonb_build_object('data', pg_temp.data_of(coalesce(item->'series', '[]')))
        ORDER BY position
    ), '[]')
    FROM jsonb_array_elements(payload->'item') WITH ORDINALITY AS i(item, position)
))
WHERE payload->>'type' = 'indicator_dashboard'
    AND jsonb_typeof(payload->'item') = 'array';

COMMIT;
