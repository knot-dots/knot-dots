BEGIN;

-- Cards of indicator dashboards referred to their indicators directly. Each
-- card now shows an indicator card, an object of its own, which the dashboard
-- refers to in the field object instead of indicator.
--
-- A dashboard gets one indicator card for each indicator that any of its
-- revisions shows. The card belongs to the organization or organizational unit
-- of the dashboard, is managed and visible like it, has the same creator and
-- is titled like its indicator. Cards that only earlier revisions show are
-- created deleted, like those of deleted dashboards.

-- The current revision of each dashboard
CREATE TEMPORARY TABLE latest_dashboard ON COMMIT DROP AS
SELECT DISTINCT ON (guid) *
FROM container
WHERE payload->>'type' = 'indicator_dashboard'
ORDER BY guid, valid_currently DESC, revision DESC;

CREATE TEMPORARY TABLE indicator_card_map ON COMMIT DROP AS
SELECT guid AS dashboard, indicator, gen_random_uuid() AS card
FROM (
    SELECT DISTINCT revision.guid, (item->>'indicator')::uuid AS indicator
    FROM container revision
    CROSS JOIN LATERAL jsonb_array_elements(revision.payload->'item') AS i(item)
    WHERE revision.payload->>'type' = 'indicator_dashboard'
        AND jsonb_typeof(revision.payload->'item') = 'array'
        AND item ? 'indicator'
) shown;

INSERT INTO container (deleted, guid, managed_by, organization, organizational_unit, payload, realm)
SELECT
    dashboard.deleted
        OR NOT coalesce(dashboard.payload->'item', '[]')
            @> jsonb_build_array(jsonb_build_object('indicator', map.indicator)),
    map.card,
    dashboard.managed_by,
    dashboard.organization,
    dashboard.organizational_unit,
    jsonb_build_object(
        'indicator', map.indicator,
        'title', coalesce(indicator.payload->>'title', ''),
        'type', 'indicator_card',
        'visibility', coalesce(dashboard.payload->>'visibility', 'organization')
    ),
    dashboard.realm
FROM indicator_card_map map
JOIN latest_dashboard dashboard ON dashboard.guid = map.dashboard
LEFT JOIN container indicator ON indicator.guid = map.indicator AND indicator.valid_currently;

INSERT INTO container_user (object, predicate, subject)
SELECT card.revision, creator.predicate, creator.subject
FROM indicator_card_map map
JOIN container card ON card.guid = map.card
JOIN latest_dashboard dashboard ON dashboard.guid = map.dashboard
JOIN container_user creator ON creator.object = dashboard.revision
WHERE creator.predicate = 'is-creator-of';

UPDATE container revision
SET payload = jsonb_set(revision.payload, '{item}', (
    SELECT coalesce(jsonb_agg(
        CASE
            WHEN item ? 'indicator'
                THEN (item - 'indicator') || jsonb_build_object('object', map.card)
            ELSE item
        END
        ORDER BY position
    ), '[]')
    FROM jsonb_array_elements(revision.payload->'item') WITH ORDINALITY AS i(item, position)
    LEFT JOIN indicator_card_map map
        ON map.dashboard = revision.guid AND map.indicator::text = item->>'indicator'
))
WHERE revision.payload->>'type' = 'indicator_dashboard'
    AND jsonb_typeof(revision.payload->'item') = 'array';

COMMIT;
