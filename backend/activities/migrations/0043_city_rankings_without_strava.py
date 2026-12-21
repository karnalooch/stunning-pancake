"""Rebuild city_rankings_mv without rides imported from Strava.

Only the view is dropped and created again; no table and no row is touched.
The owner and the grants of the old view are carried over, and the unique
index that REFRESH ... CONCURRENTLY needs is created again. The new view is
filled while it is created.
"""

from django.db import migrations

_REBUILD = """
DO $do$
DECLARE
    old_owner oid;
    old_acl aclitem[];
    entry record;
BEGIN
    SELECT relowner, relacl INTO old_owner, old_acl
    FROM pg_class WHERE oid = to_regclass('city_rankings_mv');

    DROP MATERIALIZED VIEW IF EXISTS city_rankings_mv;

    CREATE MATERIALIZED VIEW city_rankings_mv AS
    SELECT
        u.tenant_id as city_id,
        u.id as user_id,
        u.username,
        SUM(a.distance) as total_distance_m,
        COUNT(a.id) as activity_count,
        MAX(a.end_time) as last_activity_at
    FROM
        users_user u
    JOIN
        activities_activity a ON u.id = a.user_id
    WHERE
        a.is_verified = True{source_filter}
    GROUP BY
        u.tenant_id, u.id, u.username
    WITH DATA;

    CREATE UNIQUE INDEX city_rankings_user_idx ON city_rankings_mv (city_id, user_id);

    IF old_owner IS NULL THEN
        RETURN;
    END IF;
    EXECUTE format('ALTER MATERIALIZED VIEW city_rankings_mv OWNER TO %I',
                   pg_get_userbyid(old_owner));

    -- Default privileges may have granted more on the new view than the old one had.
    FOR entry IN
        SELECT DISTINCT a.grantee
        FROM pg_class c, LATERAL aclexplode(c.relacl) a
        WHERE c.oid = to_regclass('city_rankings_mv') AND a.grantee <> old_owner
    LOOP
        EXECUTE format('REVOKE ALL ON city_rankings_mv FROM %s',
            CASE WHEN entry.grantee = 0 THEN 'PUBLIC'
                 ELSE quote_ident(pg_get_userbyid(entry.grantee)) END);
    END LOOP;

    FOR entry IN
        SELECT grantee, privilege_type, is_grantable
        FROM aclexplode(old_acl) WHERE grantee <> old_owner
    LOOP
        EXECUTE format('GRANT %s ON city_rankings_mv TO %s%s',
            entry.privilege_type,
            CASE WHEN entry.grantee = 0 THEN 'PUBLIC'
                 ELSE quote_ident(pg_get_userbyid(entry.grantee)) END,
            CASE WHEN entry.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END);
    END LOOP;
END
$do$;
"""

_WITHOUT_STRAVA = """
        AND (a.external_source IS NULL OR a.external_source IN ('', 'GARMIN'))"""


def _rebuild(schema_editor, source_filter):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(_REBUILD.replace("{source_filter}", source_filter))


def forwards(apps, schema_editor):
    _rebuild(schema_editor, _WITHOUT_STRAVA)


def backwards(apps, schema_editor):
    _rebuild(schema_editor, "")


class Migration(migrations.Migration):
    dependencies = [("activities", "0042_elevation_gain")]

    operations = [migrations.RunPython(forwards, backwards)]
