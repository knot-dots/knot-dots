BEGIN;

-- Cards of indicator dashboards used to show one of four choices of data. They
-- now show the data series chosen one by one: the actual values, the objective
-- and the effects. Each card also gets an id of its own, since an indicator may
-- show in more than one card and a card may show an indicator list instead.
--
--   all                     -> actual, objective, effects
--   actual                  -> actual
--   goal_setting            -> actual, objective
--   implementation_planning -> objective, effects
--
-- The id is derived from the dashboard and the indicator, which are unique
-- together so far, so that a card keeps its id in every revision.

CREATE FUNCTION pg_temp.card_id(dashboard uuid, indicator text) RETURNS text
    LANGUAGE sql IMMUTABLE AS
$$
SELECT substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-8'
    || substr(h, 18, 3) || '-' || substr(h, 21, 12)
FROM (SELECT md5(dashboard::text || indicator) AS h) hash
$$;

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
            ELSE (item - 'data') || jsonb_build_object(
                'id', pg_temp.card_id(container.guid, item->>'indicator'),
                'series', pg_temp.series_of(item->>'data')
            )
        END
        ORDER BY position
    ), '[]')
    FROM jsonb_array_elements(payload->'item') WITH ORDINALITY AS i(item, position)
))
WHERE payload->>'type' = 'indicator_dashboard'
    AND jsonb_typeof(payload->'item') = 'array';

COMMIT;
