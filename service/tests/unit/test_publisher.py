import logging
import time
import uuid

from redis.exceptions import ConnectionError as RedisConnectionError

from app.config import Settings
from app.realtime.publisher import EventPublisher
from app.schemas.events import position_event

LOGGER = "app.realtime.publisher"
VID = uuid.UUID("11111111-1111-1111-1111-111111111111")


class FakeClient:
    def __init__(self):
        self.sent = []
        self.calls = 0
        self.error = None
        self.closed = False

    def publish(self, channel, message):
        self.calls += 1
        if self.error is not None:
            raise self.error
        self.sent.append((channel, message))

    def ping(self):
        if self.error is not None:
            raise self.error
        return True

    def close(self):
        self.closed = True


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def _event():
    return position_event(VID, 40.75, -73.99, "idle")


def _publisher(pause_s=5.0):
    client, clock = FakeClient(), FakeClock()
    return EventPublisher(client, "test:fleet", pause_s=pause_s, clock=clock), client, clock


def _dead_settings():
    return Settings(
        postgres_user="u", postgres_password="p", postgres_db="d",
        redis_url="redis://127.0.0.1:1/0",  # nothing listens on port 1
    )


def test_an_event_is_sent_as_json_on_the_channel():
    publisher, client, _ = _publisher()
    event = _event()
    assert publisher.publish(event) is True
    assert client.sent == [("test:fleet", event.model_dump_json())]
    assert publisher.dropped == 0


def test_a_redis_error_is_logged_and_never_raised(caplog):
    publisher, client, _ = _publisher()
    client.error = RedisConnectionError("down")
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        assert publisher.publish(_event()) is False
    assert publisher.dropped == 1
    assert "redis unavailable" in caplog.text


def test_events_are_dropped_without_calling_redis_while_paused():
    publisher, client, clock = _publisher(pause_s=5.0)
    client.error = RedisConnectionError("down")
    assert publisher.publish(_event()) is False  # fails, starts the pause
    client.error = None  # Redis is back, but we are still paused
    clock.now = 1.0
    assert publisher.publish(_event()) is False
    assert client.calls == 1
    assert publisher.dropped == 2
    clock.now = 5.0  # the deadline has come
    assert publisher.publish(_event()) is True
    assert len(client.sent) == 1


def test_recovery_is_logged(caplog):
    publisher, client, clock = _publisher()
    client.error = RedisConnectionError("down")
    publisher.publish(_event())
    client.error = None
    clock.now = 5.0
    with caplog.at_level(logging.INFO, logger=LOGGER):
        assert publisher.publish(_event()) is True
    assert "recovered" in caplog.text


def test_a_second_failure_pauses_again():
    publisher, client, clock = _publisher(pause_s=5.0)
    client.error = RedisConnectionError("down")
    for now, expected_calls in [(0.0, 1), (1.0, 1), (5.0, 2), (6.0, 2), (10.0, 3)]:
        clock.now = now
        assert publisher.publish(_event()) is False
        assert client.calls == expected_calls


def test_an_unexpected_error_is_logged_and_does_not_pause(caplog):
    publisher, client, _ = _publisher()
    client.error = RuntimeError("boom")
    with caplog.at_level(logging.ERROR, logger=LOGGER):
        assert publisher.publish(_event()) is False
        assert publisher.publish(_event()) is False
    assert client.calls == 2  # no pause, so it tried both times
    assert "could not be published" in caplog.text


def test_close_closes_the_client():
    publisher, client, _ = _publisher()
    publisher.close()
    assert client.closed is True


def test_a_dead_redis_gives_false_quickly_and_no_exception():
    publisher = EventPublisher.from_settings(_dead_settings())  # building it must not connect
    started = time.monotonic()
    assert publisher.publish(_event()) is False
    assert time.monotonic() - started < 2.0
    publisher.close()


def test_the_real_client_uses_one_second_timeouts():
    publisher = EventPublisher.from_settings(_dead_settings())
    kwargs = publisher._client.connection_pool.connection_kwargs
    assert kwargs["socket_timeout"] == 1.0
    assert kwargs["socket_connect_timeout"] == 1.0
    publisher.close()

def test_ping_is_true_when_redis_answers():
    publisher, _, _ = _publisher()
    assert publisher.ping() is True


def test_ping_is_false_on_a_redis_error_and_does_not_pause_publishing():
    publisher, client, _ = _publisher()
    client.error = RedisConnectionError("connection refused")
    assert publisher.ping() is False
    client.error = None
    assert publisher.publish(_event()) is True  # the failed ping did not start a pause


def test_a_dead_redis_gives_ping_false_quickly_and_no_exception():
    publisher = EventPublisher.from_settings(_dead_settings())
    started = time.monotonic()
    assert publisher.ping() is False
    assert time.monotonic() - started < 2.0
    publisher.close()