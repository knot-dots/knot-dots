BEGIN;

-- Cards of indicator dashboards used to show one of four choices of data. They
-- now show the data series chosen one by one: the actual values, the objective
-- and the effects.
--
--   all (or none)           -> actual, objective, effects
--   actual                  -> actual
--   goal_setting            -> actual, objective
--   implementation_planning -> objective, effects

CREATE FUNCTION pg_temp.series_of(data text) RETURNS jsonb
    LANGUAGE sql IMMUTABLE AS
$$
SELECT CASE data
    WHEN 'actual' THEN '["actual"]'::jsonb
    WHEN 'goal_setting' THEN '["actual", "objective"]'::jsonb
    WHEN 'implementation_planning' THEN '["objective", "effects"]'::jsonb
    ELSE '["actual", "objective", "effects"]'::jsonb
END
$$;

UPDATE container
SET payload = jsonb_set(payload, '{item}', (
    SELECT coalesce(jsonb_agg(
        CASE
            WHEN item ? 'series' THEN item
            ELSE (item - 'data') || jsonb_build_object('series', pg_temp.series_of(item->>'data'))
        END
        ORDER BY position
    ), '[]')
    FROM jsonb_array_elements(payload->'item') WITH ORDINALITY AS i(item, position)
))
WHERE payload->>'type' = 'indicator_dashboard'
    AND jsonb_typeof(payload->'item') = 'array';

COMMIT;
