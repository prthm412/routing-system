import pytest
from pydantic import ValidationError

from app.config import Settings

ENV_NAMES = [
    "POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB", "POSTGRES_HOST",
    "POSTGRES_PORT", "GRAPH_PATH", "MAX_SNAP_DISTANCE_M", "FLEET_SIZE", "FLEET_SEED",
    "GENERATOR_SEED", "GENERATOR_MIN_INTERVAL_S", "GENERATOR_MAX_INTERVAL_S",
    "SIMULATION_ENABLED", "VEHICLE_SPEED_MPS", "SIM_TICK_S", "REDIS_URL", "REDIS_CHANNEL",
    "WS_MAX_CLIENTS", "ENV_NAMES",
]


@pytest.fixture
def env(monkeypatch):
    # start from a known environment, whatever compose put in the container
    for name in ENV_NAMES:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("POSTGRES_USER", "conduit")
    monkeypatch.setenv("POSTGRES_PASSWORD", "change-me")
    monkeypatch.setenv("POSTGRES_DB", "conduit")
    return monkeypatch

def test_database_url_defaults(env):
    url = Settings().database_url()
    assert url.drivername == "postgresql+psycopg"
    assert (url.host, url.port) == ("db", 5432)
    assert (url.username, url.password, url.database) == ("conduit", "change-me", "conduit")


def test_database_url_escapes_special_characters(env):
    env.setenv("POSTGRES_PASSWORD", "p@ss/w:rd")
    url = Settings().database_url()
    assert url.password == "p@ss/w:rd"
    assert "p%40ss%2Fw%3Ard" in url.render_as_string(hide_password=False)


def test_database_url_can_swap_database_name(env):
    url = Settings().database_url("conduit_test_abc")
    assert url.database == "conduit_test_abc"
    assert url.username == "conduit"


def test_missing_password_is_an_error(env):
    env.delenv("POSTGRES_PASSWORD")
    with pytest.raises(ValidationError):
        Settings()


def test_defaults_for_graph_and_snap_limit(env):
    s = Settings()
    assert s.graph_path == "/data/processed/nyc.graph"
    assert s.max_snap_distance_m == 300.0


def test_snap_limit_can_be_overridden_by_env(env):
    env.setenv("MAX_SNAP_DISTANCE_M", "250")
    assert Settings().max_snap_distance_m == 250.0

def test_fleet_defaults(env):
    s = Settings()
    assert (s.fleet_size, s.fleet_seed) == (5, 42)

def test_generator_defaults(env):
    s = Settings()
    assert (s.generator_seed, s.generator_min_interval_s, s.generator_max_interval_s) == (42, 90.0, 180.0)

def test_simulation_defaults(env):
    s = Settings()
    assert s.simulation_enabled is False
    assert (s.vehicle_speed_mps, s.sim_tick_s) == (12.0, 1.0)


def test_simulation_can_be_enabled_by_env(env):
    env.setenv("SIMULATION_ENABLED", "true")
    assert Settings().simulation_enabled is True


def test_an_explicit_value_beats_the_environment(env):
    env.setenv("SIMULATION_ENABLED", "true")
    assert Settings(simulation_enabled=False).simulation_enabled is False


@pytest.mark.parametrize(
    "name, value",
    [("VEHICLE_SPEED_MPS", "0"), ("VEHICLE_SPEED_MPS", "-3"), ("SIM_TICK_S", "0"), ("SIM_TICK_S", "-1")],
)
def test_non_positive_speed_or_tick_is_an_error(env, name, value):
    env.setenv(name, value)
    with pytest.raises(ValidationError):
        Settings()

def test_realtime_defaults(env):
    s = Settings()
    assert s.redis_url == "redis://redis:6379/0"
    assert s.redis_channel == "conduit:fleet"
    assert s.ws_max_clients == 100


def test_realtime_settings_can_be_overridden_by_env(env):
    env.setenv("REDIS_URL", "redis://localhost:6380/1")
    env.setenv("REDIS_CHANNEL", "test:fleet")
    env.setenv("WS_MAX_CLIENTS", "5")
    s = Settings()
    assert (s.redis_url, s.redis_channel, s.ws_max_clients) == (
        "redis://localhost:6380/1", "test:fleet", 5,
    )


@pytest.mark.parametrize(
    "name, value",
    [("WS_MAX_CLIENTS", "0"), ("WS_MAX_CLIENTS", "-1"), ("REDIS_CHANNEL", "")],
)
def test_bad_realtime_settings_are_an_error(env, name, value):
    env.setenv(name, value)
    with pytest.raises(ValidationError):
        Settings()