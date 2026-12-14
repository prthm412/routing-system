from datetime import datetime, timedelta, timezone

import pytest

from app.sim.traffic import local_hour, pace, time_of_day_factor, trip_factor


def utc(*args) -> datetime:
    return datetime(*args, tzinfo=timezone.utc)


def test_local_hour_follows_new_york_winter_time():
    assert local_hour(utc(2026, 12, 14, 17, 0)) == 12.0      # EST, 5 hours behind UTC


def test_local_hour_follows_new_york_summer_time():
    assert local_hour(utc(2026, 7, 14, 17, 30)) == 13.5      # EDT, 4 hours behind UTC


def test_local_hour_needs_a_timezone():
    with pytest.raises(ValueError):
        local_hour(datetime(2026, 12, 14, 12, 0))


def test_evening_rush_is_slower_than_midday():
    evening = time_of_day_factor(utc(2026, 12, 14, 22, 30))  # 17:30 in New York
    midday = time_of_day_factor(utc(2026, 12, 14, 18, 0))    # 13:00
    assert evening == pytest.approx(0.55, abs=1e-6)
    assert midday > 0.95


def test_morning_rush_is_slower_than_the_small_hours():
    morning = time_of_day_factor(utc(2026, 12, 14, 13, 30))  # 08:30
    night = time_of_day_factor(utc(2026, 12, 14, 8, 0))      # 03:00
    assert morning == pytest.approx(0.60, abs=1e-3)
    assert night > 0.999


def test_time_of_day_factor_stays_above_zero_and_at_most_one():
    start = utc(2026, 12, 14, 5, 0)
    for minute in range(24 * 60):
        assert 0 < time_of_day_factor(start + timedelta(minutes=minute)) <= 1.0


def test_trip_factor_is_the_same_every_time():
    assert trip_factor(42, "abc") == trip_factor(42, "abc")


def test_trip_factor_differs_between_trips_and_between_seeds():
    assert trip_factor(42, "abc") != trip_factor(42, "abd")
    assert trip_factor(42, "abc") != trip_factor(43, "abc")


def test_trip_factor_stays_in_its_range():
    for i in range(1000):
        assert 0.8 <= trip_factor(42, f"trip-{i}") < 1.2


def test_trip_factor_uses_the_whole_range():
    factors = [trip_factor(42, f"trip-{i}") for i in range(1000)]
    assert min(factors) < 0.82
    assert max(factors) > 1.18
    assert abs(sum(factors) / len(factors) - 1.0) < 0.02


def test_pace_is_the_clock_number_times_the_trip_number():
    moment = utc(2026, 12, 14, 22, 30)
    assert pace(moment, 42, "abc") == pytest.approx(time_of_day_factor(moment) * trip_factor(42, "abc"))