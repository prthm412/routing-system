import asyncio
import logging
import uuid

import pytest
from redis.exceptions import ConnectionError as RedisConnectionError

from app.config import Settings
from app.realtime.hub import FleetHub, Refused
from app.schemas.events import delivery_update_event, position_event

LOGGER = "app.realtime.hub"
VID = uuid.UUID("11111111-1111-1111-1111-111111111111")
DID = uuid.UUID("22222222-2222-2222-2222-222222222222")


class FakePubSub:
    """Stands in for redis' PubSub. Put messages in `items`; an exception in there is raised."""

    def __init__(self, subscribe_error=None):
        self.items = asyncio.Queue()
        self.subscribe_error = subscribe_error
        self.channel = None
        self.closed = False

    async def subscribe(self, channel):
        if self.subscribe_error is not None:
            raise self.subscribe_error
        self.channel = channel

    async def get_message(self, ignore_subscribe_messages=False, timeout=0.0):
        try:
            item = await asyncio.wait_for(self.items.get(), timeout)
        except TimeoutError:
            return None
        if isinstance(item, Exception):
            raise item
        return {"type": "message", "channel": self.channel, "data": item}

    async def aclose(self):
        self.closed = True


class FakeRedis:
    def __init__(self, pubsub):
        self._pubsub = pubsub
        self.closed = False

    def pubsub(self):
        return self._pubsub

    async def aclose(self):
        self.closed = True


class Factory:
    """Hands out the given pubsubs one by one. When they run out, Redis is 'down'."""

    def __init__(self, *pubsubs):
        self.pubsubs = list(pubsubs)
        self.clients = []

    def __call__(self):
        pubsub = self.pubsubs.pop(0) if self.pubsubs else down()
        client = FakeRedis(pubsub)
        self.clients.append(client)
        return client


def down():
    return FakePubSub(subscribe_error=RedisConnectionError("connection refused"))


class Sleeps:
    """Replaces asyncio.sleep in the hub: records the delays and never really waits."""

    def __init__(self):
        self.delays = []

    async def __call__(self, seconds):
        self.delays.append(seconds)
        await asyncio.sleep(0.001)


def _hub(factory, sleeps=None, **kwargs):
    kwargs.setdefault("poll_s", 0.01)
    kwargs.setdefault("sleep", sleeps or Sleeps())
    kwargs.setdefault("max_clients", 100)
    max_clients = kwargs.pop("max_clients")
    return FleetHub(factory, "test:fleet", max_clients, **kwargs)


def _position(lat=40.75):
    return position_event(VID, lat, -73.99, "idle")


def _text(event):
    return event.model_dump_json()


async def _until(predicate, timeout=2.0):
    deadline = asyncio.get_running_loop().time() + timeout
    while not predicate():
        assert asyncio.get_running_loop().time() < deadline, "timed out"
        await asyncio.sleep(0.005)


async def _next(subscription):
    return await asyncio.wait_for(subscription.next(), 2.0)


def test_a_message_reaches_every_client_as_the_same_json():
    async def scenario():
        pubsub = FakePubSub()
        hub = _hub(Factory(pubsub))
        await hub.start()
        a, b = hub.subscribe(), hub.subscribe()
        event = _position()
        pubsub.items.put_nowait(_text(event).encode())
        got = (await _next(a), await _next(b))
        await hub.stop()
        return event, got

    event, got = asyncio.run(scenario())
    assert got == (_text(event), _text(event))


def test_messages_arrive_in_the_order_they_were_published():
    async def scenario():
        pubsub = FakePubSub()
        hub = _hub(Factory(pubsub))
        await hub.start()
        client = hub.subscribe()
        events = [_position(40.70 + i / 100) for i in range(5)]
        for event in events:
            pubsub.items.put_nowait(_text(event).encode())
        got = [await _next(client) for _ in events]
        await hub.stop()
        return events, got

    events, got = asyncio.run(scenario())
    assert got == [_text(e) for e in events]


def test_it_listens_on_the_configured_channel_and_relays_both_event_types():
    async def scenario():
        pubsub = FakePubSub()
        hub = _hub(Factory(pubsub))
        await hub.start()
        client = hub.subscribe()
        update = delivery_update_event(DID, VID, "picked_up")
        pubsub.items.put_nowait(_text(update).encode())
        got = await _next(client)
        await hub.stop()
        return pubsub.channel, update, got

    channel, update, got = asyncio.run(scenario())
    assert channel == "test:fleet"
    assert got == _text(update)


def test_a_client_that_left_gets_nothing_and_does_not_count():
    async def scenario():
        pubsub = FakePubSub()
        hub = _hub(Factory(pubsub))
        await hub.start()
        gone, stays = hub.subscribe(), hub.subscribe()
        hub.unsubscribe(gone)
        count = hub.client_count
        pubsub.items.put_nowait(_text(_position()).encode())
        await _next(stays)
        leftovers = gone._queue.qsize()
        await hub.stop()
        return count, leftovers

    count, leftovers = asyncio.run(scenario())
    assert count == 1
    assert leftovers == 0


@pytest.mark.parametrize(
    "bad",
    [
        b"not json at all",
        b'{"type": "position"}',  # no data, no ts
        b'{"type": "nope", "data": {}, "ts": "2026-12-02T10:00:00.000Z"}',
        b"[1, 2, 3]",
        42,  # not even bytes
    ],
)
def test_an_invalid_message_is_dropped_and_logged_and_the_next_one_still_arrives(bad, caplog):
    caplog.set_level(logging.WARNING, logger=LOGGER)

    async def scenario():
        pubsub = FakePubSub()
        hub = _hub(Factory(pubsub))
        await hub.start()
        client = hub.subscribe()
        pubsub.items.put_nowait(bad)
        good = _position()
        pubsub.items.put_nowait(_text(good).encode())
        got = await _next(client)
        await hub.stop()
        return good, got

    good, got = asyncio.run(scenario())
    assert got == _text(good)  # the bad one never reached the client
    assert [r.levelno for r in caplog.records if r.name == LOGGER] == [logging.WARNING]
    assert "invalid message" in caplog.text


def test_a_slow_client_is_closed_and_the_others_do_not_notice(caplog):
    caplog.set_level(logging.WARNING, logger=LOGGER)

    async def scenario():
        pubsub = FakePubSub()
        hub = _hub(Factory(pubsub), queue_size=3)
        await hub.start()
        slow, quick = hub.subscribe(), hub.subscribe()
        first = [_position(40.70 + i / 100) for i in range(3)]
        for event in first:
            pubsub.items.put_nowait(_text(event).encode())
        drained = [await _next(quick) for _ in first]  # quick keeps up, slow never reads
        overflow = _position(40.99)
        pubsub.items.put_nowait(_text(overflow).encode())
        last = await _next(quick)
        ends = (await _next(slow), await _next(slow))  # the second call must not hang
        result = (drained, last, ends, slow.close_code, slow.close_reason, quick.closed, hub.client_count)
        await hub.stop()
        return first, overflow, result

    first, overflow, (drained, last, ends, code, reason, quick_closed, count) = asyncio.run(scenario())
    assert drained == [_text(e) for e in first]
    assert last == _text(overflow)
    assert ends == (None, None)
    assert (code, reason) == (1013, "too slow")
    assert quick_closed is False
    assert count == 1
    assert "could not keep up" in caplog.text


def test_the_client_limit_refuses_the_next_one_until_someone_leaves():
    async def scenario():
        hub = _hub(Factory(FakePubSub()), max_clients=2)
        await hub.start()
        a, b = hub.subscribe(), hub.subscribe()
        with pytest.raises(Refused) as full:
            hub.subscribe()
        hub.unsubscribe(a)
        c = hub.subscribe()
        await hub.stop()
        return full.value.reason, c

    reason, c = asyncio.run(scenario())
    assert reason == "too many clients"
    assert c is not None


def test_with_redis_down_the_hub_starts_anyway_and_refuses_clients():
    async def scenario():
        hub = _hub(Factory(down()))
        await asyncio.wait_for(hub.start(), 2)  # must not hang or raise
        connected = hub.connected
        with pytest.raises(Refused) as refused:
            hub.subscribe()
        await hub.stop()
        return connected, refused.value.reason

    connected, reason = asyncio.run(scenario())
    assert connected is False
    assert reason == "realtime feed unavailable"


def test_when_redis_drops_every_client_is_closed_and_the_hub_comes_back():
    async def scenario():
        first, second = FakePubSub(), FakePubSub()
        factory = Factory(first, second)
        hub = _hub(factory)
        await hub.start()
        a, b = hub.subscribe(), hub.subscribe()
        first.items.put_nowait(RedisConnectionError("connection lost"))
        ends = (await _next(a), await _next(b))
        codes = (a.close_code, a.close_reason, b.close_code)
        await _until(lambda: hub.connected and len(factory.clients) == 2)
        late = hub.subscribe()  # allowed again
        event = _position()
        second.items.put_nowait(_text(event).encode())
        got = await _next(late)
        closed = (factory.clients[0].closed, first.closed)  # the broken connection was cleaned up
        await hub.stop()
        return ends, codes, event, got, closed

    ends, codes, event, got, closed = asyncio.run(scenario())
    assert ends == (None, None)
    assert codes == (1013, "realtime feed lost", 1013)
    assert got == _text(event)
    assert closed == (True, True)


def test_reconnecting_waits_longer_each_time_up_to_a_cap_and_starts_over_after_a_success():
    async def scenario():
        sleeps = Sleeps()
        works = FakePubSub()
        factory = Factory(down(), down(), works, down(), down(), down(), down(), down())
        hub = _hub(factory, sleeps, backoff_start_s=1.0, backoff_max_s=4.0)
        await hub.start()
        await _until(lambda: works.channel == "test:fleet")  # the third attempt worked
        works.items.put_nowait(RedisConnectionError("lost again"))
        await _until(lambda: len(sleeps.delays) >= 8)
        await hub.stop()
        return sleeps.delays[:8]

    delays = asyncio.run(scenario())
    # two failures, a success, then the connection drops: the wait starts at 1 s again
    assert delays == [1.0, 2.0, 1.0, 2.0, 4.0, 4.0, 4.0, 4.0]


def test_a_bug_while_relaying_is_logged_and_the_hub_reconnects(caplog):
    caplog.set_level(logging.ERROR, logger=LOGGER)

    async def scenario():
        first, second = FakePubSub(), FakePubSub()
        factory = Factory(first, second)
        hub = _hub(factory)
        await hub.start()
        client = hub.subscribe()
        first.items.put_nowait(RuntimeError("a bug, not an outage"))
        end = await _next(client)
        await _until(lambda: hub.connected and len(factory.clients) == 2)
        await hub.stop()
        return end

    assert asyncio.run(scenario()) is None
    assert "failed unexpectedly" in caplog.text


def test_stopping_closes_the_clients_and_the_redis_connection():
    async def scenario():
        pubsub = FakePubSub()
        factory = Factory(pubsub)
        hub = _hub(factory)
        await hub.start()
        client = hub.subscribe()
        await hub.stop()
        end = await _next(client)
        return end, client.close_code, hub.connected, pubsub.closed, factory.clients[0].closed

    end, code, connected, pubsub_closed, client_closed = asyncio.run(scenario())
    assert end is None
    assert code == 1001
    assert connected is False
    assert (pubsub_closed, client_closed) == (True, True)


def test_a_hub_built_from_settings_does_not_connect_until_started():
    settings = Settings(
        postgres_user="u", postgres_password="p", postgres_db="d",
        redis_url="redis://127.0.0.1:1/0",  # nothing listens on port 1
        ws_max_clients=7,
    )

    async def scenario():
        hub = FleetHub.from_settings(settings)
        before = hub.connected
        await asyncio.wait_for(hub.start(), 5)  # a dead Redis must not stop the app
        after = hub.connected
        await hub.stop()
        return before, after, hub._max_clients

    assert asyncio.run(scenario()) == (False, False, 7)