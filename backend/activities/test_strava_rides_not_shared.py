"""A ride imported from Strava before the switch-off stays stored and counts nowhere shared."""

import importlib
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from activities.admin_stats import build_dashboard_stats, build_department_analytics
from activities.heatmap import HEATMAP_GLOBAL_SCOPE, _scoped_heatmap_activities
from activities.leaderboard_credit import credit_verified_activity
from activities.leaderboards import LeaderboardService
from activities.models import Activity
from activities.ride_sources import is_shareable, shareable_q
from activities.tasks import recalculate_city_leaderboard
from activities.views import generate_insights
from users.departments import Department
from users.models import Tenant

User = get_user_model()


@pytest.fixture(autouse=True)
def _no_view_refresh():
    """The task queued by a recalculation; SQLite has no materialized views."""
    with patch("activities.tasks.refresh_city_rankings_mv.delay"):
        yield


postgres_only = pytest.mark.skipif(
    connection.vendor != "postgresql", reason="materialized views exist only on PostgreSQL"
)


@pytest.fixture
def city(db):
    return Tenant.objects.create(name="Strava City", is_active=True)


def _user(city, name, **extra):
    return User.objects.create_user(
        username=name, email=f"{name}@test.com", password="pass", tenant=city, **extra
    )


def _ride(user, metres, source=None):
    """An already imported ride: saved as the old import saved it."""
    start = timezone.now() - timedelta(hours=2)
    return Activity.objects.create(
        user=user,
        tenant=user.tenant,
        type="BIKE",
        start_time=start,
        end_time=start + timedelta(hours=1),
        duration=timedelta(hours=1),
        distance=metres,
        external_source=source,
        external_id=f"{source}-{metres}" if source else None,
        is_verified=True,
        verification_score=1.0,
    )


@pytest.fixture
def rider(city):
    return _user(city, "rider", role="ATHLETE")


@pytest.fixture
def rides(rider):
    return {
        "own": _ride(rider, 10_000),
        "garmin": _ride(rider, 5_000, "GARMIN"),
        "strava": _ride(rider, 100_000, "STRAVA"),
    }


@pytest.mark.django_db
def test_the_one_rule(rides):
    kept = set(Activity.objects.filter(shareable_q()))
    assert kept == {rides["own"], rides["garmin"]}
    assert [is_shareable(rides[k]) for k in ("own", "garmin", "strava")] == [True, True, False]
    assert Activity.objects.filter(pk=rides["strava"].pk).exists()


@pytest.mark.django_db
def test_no_credit_for_points_events_or_leaderboard(rides):
    with patch("core.redis_cluster.get_redis") as redis:
        assert credit_verified_activity(rides["strava"]) is False
    redis.assert_not_called()


@pytest.mark.django_db
def test_recalculated_city_leaderboard(city, rider, rides):
    with patch.object(LeaderboardService, "batch_recalculate") as write:
        recalculate_city_leaderboard(str(city.id))
    write.assert_called_once_with(str(city.id), {rider.id: 15.0})


@pytest.mark.django_db
def test_city_with_only_strava_rides_loses_its_old_sums(city, rider):
    _ride(rider, 100_000, "STRAVA")
    with (
        patch.object(LeaderboardService, "batch_recalculate") as write,
        patch.object(LeaderboardService, "reset") as reset,
    ):
        recalculate_city_leaderboard(str(city.id))
    write.assert_not_called()
    reset.assert_called_once_with(str(city.id), scope="city")


@pytest.mark.django_db
def test_admin_statistics_and_insights(city, rider, rides):
    admin = _user(city, "boss", role="TENANT_ADMIN")
    department = Department.objects.create(tenant=city, name="Works")
    department.members.add(rider)

    stats = build_dashboard_stats(admin, refresh=True, allow_stale=False)
    assert stats["total_activities"] == 2
    assert stats["total_distance_km"] == 15.0
    assert stats["per_tenant"][0]["distance_km"] == 15.0
    assert stats["per_department"][0]["distance_km"] == 15.0
    assert sum(day["bike"] for day in stats["weekly_activity_breakdown"]) == 2
    assert build_department_analytics(admin, refresh=True)[0]["distance_km"] == 15.0
    with patch("activities.admin_stats.get_cached_dashboard_stats", return_value=None):
        assert generate_insights(admin)[2]["desc"].startswith("2 ")


@pytest.mark.django_db
def test_department_leaderboard(city, rider, rides):
    department = Department.objects.create(tenant=city, name="Works")
    department.members.add(rider)
    client = APIClient()
    client.force_authenticate(_user(city, "viewer", role="ATHLETE"))
    response = client.get(f"/api/activities/leaderboard/department/{department.id}/")
    assert response.json() == [{"username": "rider", "total_km": 15.0}]


@pytest.mark.django_db
def test_city_of_the_week(city, rider, rides):
    client = APIClient()
    client.force_authenticate(rider)
    response = client.get("/api/events/city-hub/")
    assert response.json()["city_of_week"]["score_km"] == 15.0


@pytest.mark.django_db
def test_heatmap_leaves_the_imported_route_out(rider):
    from django.contrib.gis.geos import LineString

    route = LineString((22.27, 52.16), (22.28, 52.17), srid=4326)
    own = _ride(rider, 1_000)
    imported = _ride(rider, 2_000, "STRAVA")
    Activity.objects.filter(pk__in=[own.pk, imported.pk]).update(route_path=route)
    shown = _scoped_heatmap_activities(HEATMAP_GLOBAL_SCOPE)
    assert list(shown.values_list("pk", flat=True)) == [own.pk]


def _ride_with_route(rider, latitude, source=None, verified=True):
    from django.contrib.gis.geos import LineString

    ride = _ride(rider, int(latitude * 100), source)
    route = LineString([(22.0 + i / 1000, latitude) for i in range(25)], srid=4326)
    Activity.objects.filter(pk=ride.pk).update(route_path=route, is_verified=verified)
    return ride


@pytest.mark.django_db
def test_weekly_model_training_never_reads_a_strava_ride(rider):
    from activities.ml_retrain import retrain_ml_model

    own = _ride_with_route(rider, 52.1)
    _ride_with_route(rider, 52.2, "STRAVA")
    with patch("activities.ride_points.recorded_points", return_value=None) as read:
        retrain_ml_model()
    assert [call.args[0].pk for call in read.call_args_list] == [own.pk]


@postgres_only  # the local runner replaces GEOS, so routes have no real points
@pytest.mark.django_db
def test_model_calibration_never_reads_a_strava_ride(rider):
    from activities.ml_retrain import calibrate_ml_from_sim

    _ride_with_route(rider, 52.1)
    _ride_with_route(rider, 52.2, "STRAVA")
    _ride_with_route(rider, 52.3, verified=False)
    _ride_with_route(rider, 52.4, "STRAVA", verified=False)
    with patch("activities.ml_anomaly.extract_features", return_value=None) as read:
        calibrate_ml_from_sim()
    assert {call.args[0][0].lat for call in read.call_args_list} == {52.1}


@pytest.mark.django_db
def test_statistics_export_of_an_organisation(city, rides):
    client = APIClient()
    client.force_authenticate(_user(city, "boss", role="TENANT_ADMIN"))
    data = client.get("/api/activities/export/statistics/").json()["data"]
    assert data["total_activities"] == 2
    assert data["total_distance_km"] == 15.0
    assert data["verified_count"] == 2


@pytest.mark.django_db
def test_department_analytics(city, rider):
    department = Department.objects.create(tenant=city, name="Works")
    department.members.add(rider)
    client = APIClient()
    client.force_authenticate(_user(city, "viewer", role="ATHLETE"))
    url = f"/api/activities/analytics/?department={department.id}"
    Activity.objects.filter(pk=_ride(rider, 5_000).pk).update(type="RUN")
    before = client.get(url).json()
    assert before["race_predictions"]

    # longer, so it would set the predictions and the load if it were counted
    Activity.objects.filter(pk=_ride(rider, 30_000, "STRAVA").pk).update(type="RUN")
    assert client.get(url).json() == before


@pytest.mark.django_db
def test_calibration_takes_no_strava_ride_for_a_cheat(rider, tmp_path):
    from activities.ml_retrain import calibrate_ml_from_sim

    clean = [_ride_with_route(rider, 52.0 + i / 100) for i in range(10)]
    cheat = _ride_with_route(rider, 53.0, verified=False)
    _ride_with_route(rider, 53.1, "STRAVA", verified=False)

    # A route that says which ride it is, also where GEOS is replaced (run_pytest.py).
    route = property(
        lambda ride: SimpleNamespace(coords=[(22.0, float(ride.pk))] * 25),
        lambda ride, value: None,
    )
    with (
        patch.object(Activity, "route_path", route),
        patch(
            "activities.ml_anomaly.extract_features",
            side_effect=lambda points: [points[0].lat] * 8,
        ) as read,
        patch("activities.ml_retrain.MODEL_PATH", tmp_path / "model.pkl"),
    ):
        result = calibrate_ml_from_sim()

    assert result["status"] == "ok"
    assert result["anomalous_samples_validated"] == 1
    assert {call.args[0][0].lat for call in read.call_args_list} == {
        float(ride.pk) for ride in [*clean, cheat]
    }


def _view_rows():
    with connection.cursor() as cursor:
        cursor.execute("REFRESH MATERIALIZED VIEW city_rankings_mv")
        cursor.execute("SELECT user_id, total_distance_m, activity_count FROM city_rankings_mv")
        return cursor.fetchall()


def _view_access():
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT pg_get_userbyid(relowner), relacl::text FROM pg_class "
            "WHERE oid = to_regclass('city_rankings_mv')"
        )
        access = cursor.fetchone()
        cursor.execute("SELECT indexdef FROM pg_indexes WHERE tablename = 'city_rankings_mv'")
        return access, cursor.fetchall()


@postgres_only
@pytest.mark.django_db
def test_materialized_city_ranking(rider, rides):
    assert _view_rows() == [(rider.id, 15_000.0, 2)]


@postgres_only
@pytest.mark.django_db
def test_view_rebuild_keeps_access_and_can_be_undone(rider, rides):
    migration = importlib.import_module("activities.migrations.0043_city_rankings_without_strava")
    with connection.cursor() as cursor:
        cursor.execute("GRANT SELECT ON city_rankings_mv TO PUBLIC")
    before = _view_access()
    assert "UNIQUE" in before[1][0][0]

    with connection.schema_editor(atomic=False) as editor:
        migration.backwards(None, editor)
    assert _view_access() == before
    assert _view_rows() == [(rider.id, 115_000.0, 3)]

    with connection.schema_editor(atomic=False) as editor:
        migration.forwards(None, editor)
    assert _view_access() == before
    assert _view_rows() == [(rider.id, 15_000.0, 2)]
