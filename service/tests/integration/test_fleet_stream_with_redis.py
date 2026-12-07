"""The fleet stream end to end: the real app on a real port, the compose `redis` service,
and plain websocket clients."""

import logging
import threading
import time
import uuid
from contextlib import contextmanager

import pytest
import redis
import uvicorn
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from websockets.exceptions import ConnectionClosed
from websockets.sync.client import connect

from app.core.assignment import create_delivery
from app.main import create_app
from app.realtime import hub as hub_module
from app.realtime.publisher import EventPublisher
from app.schemas.events import DeliveryUpdateEvent, PositionEvent, parse_event, position_event
from app.schemas.geo import Point

HUB_LOGGER = "app.realtime.hub"
VEHICLE = uuid.UUID("11111111-1111-1111-1111-111111111111")
DEAD_REDIS = "redis://127.0.0.1:1/0"  # nothing listens on port 1


def _at(city, node):
    lat, lon = city.coordinates([node])[0]
    return {"lat": lat, "lon": lon}


def _point(city, node):
    return Point(**_at(city, node))


def _position(lat=40.75):
    return position_event(VEHICLE, lat, -73.99, "idle")


@pytest.fixture
def app_settings(settings, clean_db):
    """Settings for an app on the temporary database, with this run's own Redis channel."""
    return settings.model_copy(update={"postgres_db": clean_db.url.database})


@pytest.fixture
def publisher(app_settings):
    publisher = EventPublisher.from_settings(app_settings)
    yield publisher
    publisher.close()


@contextmanager
def running_app(app_settings):
    """The real app on a real port in its own thread, so it has its own event loop like in
       production. Yields the app (to look at its state) and the websocket URL."""
    app = create_app(app_settings)
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        deadline = time.monotonic() + 15
        while not server.started:
            assert thread.is_alive(), "the server stopped while starting"
            assert time.monotonic() < deadline, "the server did not start"
            time.sleep(0.02)
        port = server.servers[0].sockets[0].getsockname()[1]
        yield app, f"ws://127.0.0.1:{port}/ws/fleet"
    finally:
        server.should_exit = True
        thread.join(10)


def _open(url):
    return connect(url, open_timeout=5)


def _wait_for(predicate, seconds=5.0):
    deadline = time.monotonic() + seconds
    while not predicate():
        assert time.monotonic() < deadline, "timed out waiting"
        time.sleep(0.01)


def _publish(publisher, event):
    assert publisher.publish(event) is True  # fails loudly if Redis can't be reached


def _read_until(socket, is_last, seconds=15.0):
    events, deadline = [], time.monotonic() + seconds
    while True:
        left = deadline - time.monotonic()
        assert left > 0, f"timed out after {len(events)} events"
        event = parse_event(socket.recv(timeout=left))
        events.append(event)
        if is_last(event):
            return events


def _sim_settings(app_settings):
    return app_settings.model_copy(update={
        "simulation_enabled": True,
        "sim_tick_s": 0.05,
        "vehicle_speed_mps": 340.0,  # 17 m per tick, so a 170 m leg takes 10 ticks
        "generator_min_interval_s": 3600.0,  # no random customer during a test
        "generator_max_interval_s": 3600.0,
    })


def test_what_the_simulation_does_reaches_a_websocket_client(
    app_settings, clean_db, place_vehicle, city
):
    vehicle = place_vehicle(0)
    with running_app(_sim_settings(app_settings)) as (app, url), _open(url) as socket:
        _wait_for(lambda: app.state.hub.client_count == 1)
        with Session(clean_db) as s:
            delivery_id = create_delivery(s, city, _point(city, 2), _point(city, 4), 300.0)
        events = _read_until(
            socket, lambda e: isinstance(e, DeliveryUpdateEvent) and e.data.status == "delivered"
        )
    updates = [e for e in events if isinstance(e, DeliveryUpdateEvent)]
    assert [u.data.status for u in updates] == ["picked_up", "delivered"]
    assert {u.data.id for u in updates} == {delivery_id}
    positions = [e for e in events if isinstance(e, PositionEvent)]
    assert {p.data.id for p in positions} == {vehicle}
    assert {"to_pickup", "to_dropoff"} <= {p.data.status for p in positions}


def test_every_connected_client_gets_each_event(app_settings, publisher):
    with running_app(app_settings) as (app, url), _open(url) as first, _open(url) as second:
        _wait_for(lambda: app.state.hub.client_count == 2)
        event = _position()
        _publish(publisher, event)
        assert first.recv(timeout=5) == event.model_dump_json()
        assert second.recv(timeout=5) == event.model_dump_json()


@pytest.mark.parametrize(
    "bad",
    [
        "not json",
        '{"type": "position"}',
        '{"type": "nope", "data": {}, "ts": "2026-12-02T10:00:00.000Z"}',
    ],
)
def test_an_invalid_message_on_the_channel_never_reaches_a_client(app_settings, bad, caplog):
    caplog.set_level(logging.WARNING, logger=HUB_LOGGER)
    raw = redis.Redis.from_url(app_settings.redis_url)
    good = _position()
    try:
        with running_app(app_settings) as (app, url), _open(url) as socket:
            _wait_for(lambda: app.state.hub.client_count == 1)
            raw.publish(app_settings.redis_channel, bad)  # one connection, so the order is kept
            raw.publish(app_settings.redis_channel, good.model_dump_json())
            assert socket.recv(timeout=5) == good.model_dump_json()  # the bad one never came
    finally:
        raw.close()
    assert "invalid message" in caplog.text


def test_a_client_that_vanishes_does_not_disturb_the_others(app_settings, publisher):
    with running_app(app_settings) as (app, url), _open(url) as stays:
        gone = _open(url)
        _wait_for(lambda: app.state.hub.client_count == 2)
        gone.socket.close()  # no goodbye: the connection just drops
        _wait_for(lambda: app.state.hub.client_count == 1)

        event = _position()
        _publish(publisher, event)
        assert stays.recv(timeout=5) == event.model_dump_json()

        with _open(url) as newcomer:  # and the door is still open
            _wait_for(lambda: app.state.hub.client_count == 2)
            later = _position(40.80)
            _publish(publisher, later)
            assert newcomer.recv(timeout=5) == later.model_dump_json()
            assert stays.recv(timeout=5) == later.model_dump_json()


def test_what_a_client_sends_never_reaches_redis(app_settings, publisher):
    spy_connection = redis.Redis.from_url(app_settings.redis_url)
    spy = spy_connection.pubsub()
    spy.subscribe(app_settings.redis_channel)
    assert spy.get_message(timeout=5)["type"] == "subscribe"
    marker = _position(40.99)
    try:
        with running_app(app_settings) as (app, url), _open(url) as socket:
            _wait_for(lambda: app.state.hub.client_count == 1)
            socket.send("hello")
            socket.send(_position().model_dump_json())  # even a perfectly valid event
            socket.send(b"\x00\x01")
            time.sleep(0.5)  # time for the server to (not) pass them on
            _publish(publisher, marker)
            seen, deadline = [], time.monotonic() + 5
            while marker.model_dump_json() not in seen:
                assert time.monotonic() < deadline, f"never saw the marker; saw {seen}"
                message = spy.get_message(timeout=0.2)
                if message is not None:
                    seen.append(message["data"].decode())
    finally:
        spy.close()
        spy_connection.close()
    assert seen == [marker.model_dump_json()]


def test_a_quiet_channel_does_not_drop_the_feed(app_settings, publisher, monkeypatch, caplog):
    caplog.set_level(logging.WARNING, logger=HUB_LOGGER)
    monkeypatch.setattr(hub_module, "HEALTH_CHECK_INTERVAL_S", 1)  # ping an idle connection every second
    with running_app(app_settings) as (app, url), _open(url) as socket:
        _wait_for(lambda: app.state.hub.client_count == 1)
        time.sleep(4)  # nothing is published: the channel is quiet
        assert app.state.hub.connected is True
        event = _position()
        _publish(publisher, event)
        assert socket.recv(timeout=5) == event.model_dump_json()
    assert "feed lost" not in caplog.text


def test_with_redis_down_the_app_starts_and_a_client_is_told_why(app_settings):
    dead = app_settings.model_copy(update={"redis_url": DEAD_REDIS})
    with running_app(dead) as (app, url), _open(url) as socket:
        with pytest.raises(ConnectionClosed) as closed:
            socket.recv(timeout=5)
    assert (closed.value.rcvd.code, closed.value.rcvd.reason) == (1013, "realtime feed unavailable")


def test_the_rest_api_keeps_working_with_redis_down(app_settings, place_vehicle, city):
    dead = app_settings.model_copy(update={"redis_url": DEAD_REDIS})
    place_vehicle(0)
    with TestClient(create_app(dead)) as client:
        res = client.post("/deliveries", json={"pickup": _at(city, 1), "dropoff": _at(city, 3)})
        assert res.status_code == 201
        assert client.get("/vehicles").status_code == 200
        assert client.app.state.publisher.dropped == 1  # the announcement was tried, then dropped