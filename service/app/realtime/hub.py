"""Listens to Redis once and hands every message to each connected client.

One subscriber per process and one small mailbox per client, so a slow or broken
client only ever hurts itself. Redis pub/sub is not durable: a message that arrives
while a client is away (or while Redis is down) is gone, and clients resync from REST."""

import asyncio
import logging
from collections.abc import Callable

import redis.asyncio as aioredis
from redis.exceptions import RedisError

from app.config import Settings
from app.schemas.events import parse_event

log = logging.getLogger(__name__)

# WebSocket close codes
GOING_AWAY = 1001  # the server is shutting down
TRY_AGAIN_LATER = 1013  # too busy, too slow, or the feed is down

CLIENT_QUEUE_SIZE = 100  # messages a client may fall behind before it is closed
POLL_S = 1.0  # how long one read waits; every wake-up also runs redis-py's idle health check
HEALTH_CHECK_INTERVAL_S = 15  # ping an idle connection this often
CONNECT_TIMEOUT_S = 1.0
BACKOFF_START_S = 1.0  # wait before the first reconnect, doubled after each failure
BACKOFF_MAX_S = 30.0
FIRST_ATTEMPT_WAIT_S = 3.0  # start() waits at most this long for the first connection attempt

_CLOSED = object()


class Refused(Exception):
    """subscribe() said no. `reason` is short enough for a WebSocket close frame."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class Subscription:
    """One client's mailbox. The WebSocket route reads it with next()."""

    def __init__(self, size: int) -> None:
        self._queue: asyncio.Queue = asyncio.Queue(maxsize=size)
        self.close_code: int | None = None
        self.close_reason = ""

    @property
    def closed(self) -> bool:
        return self.close_code is not None

    async def next(self) -> str | None:
        """The next message (JSON text), or None once the hub has closed this client.
           When None comes back, close_code and close_reason say how to close the socket."""
        item = await self._queue.get()
        if item is _CLOSED:
            self._queue.put_nowait(_CLOSED)  # so a second call does not wait forever
            return None
        return item

    def _push(self, text: str) -> bool:
        if self.closed:
            return True
        try:
            self._queue.put_nowait(text)
        except asyncio.QueueFull:
            return False
        return True

    def _close(self, code: int, reason: str) -> None:
        if self.closed:
            return
        self.close_code, self.close_reason = code, reason
        while not self._queue.empty():  # a closing client does not need its backlog
            self._queue.get_nowait()
        self._queue.put_nowait(_CLOSED)


class FleetHub:
    def __init__(
        self,
        client_factory: Callable,
        channel: str,
        max_clients: int,
        *,
        queue_size: int = CLIENT_QUEUE_SIZE,
        poll_s: float = POLL_S,
        backoff_start_s: float = BACKOFF_START_S,
        backoff_max_s: float = BACKOFF_MAX_S,
        sleep: Callable = asyncio.sleep,
    ) -> None:
        self._client_factory = client_factory
        self._channel = channel
        self._max_clients = max_clients
        self._queue_size = queue_size
        self._poll_s = poll_s
        self._backoff_start_s = backoff_start_s
        self._backoff_max_s = backoff_max_s
        self._sleep = sleep
        self._clients: set[Subscription] = set()
        self._task: asyncio.Task | None = None
        self._settled = asyncio.Event()
        self.connected = False  # True while the subscription to Redis is up

    @classmethod
    def from_settings(cls, settings: Settings) -> "FleetHub":
        def new_client():
            # from_url does not connect. No read timeout: a quiet channel is normal.
            return aioredis.Redis.from_url(
                settings.redis_url,
                socket_connect_timeout=CONNECT_TIMEOUT_S,
                health_check_interval=HEALTH_CHECK_INTERVAL_S,
            )

        return cls(new_client, settings.redis_channel, settings.ws_max_clients)

    @property
    def client_count(self) -> int:
        return len(self._clients)

    def subscribe(self) -> Subscription:
        """Add a client. Raises Refused when the feed is down or the server is full."""
        if not self.connected:
            raise Refused("realtime feed unavailable")
        if len(self._clients) >= self._max_clients:
            raise Refused("too many clients")
        subscription = Subscription(self._queue_size)
        self._clients.add(subscription)
        return subscription

    def unsubscribe(self, subscription: Subscription) -> None:
        self._clients.discard(subscription)

    async def start(self) -> None:
        """Start listening. Returns once the first connection attempt has either worked or
           failed, so a dead Redis delays the app by a moment but never stops it."""
        self._task = asyncio.create_task(self._run(), name="fleet-hub")
        try:
            await asyncio.wait_for(self._settled.wait(), FIRST_ATTEMPT_WAIT_S)
        except TimeoutError:
            log.warning("redis did not answer in %.0f s; the feed keeps trying", FIRST_ATTEMPT_WAIT_S)

    async def stop(self) -> None:
        task, self._task = self._task, None
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        self.connected = False
        self._close_all(GOING_AWAY, "server shutting down")

    async def _run(self) -> None:
        delay = self._backoff_start_s
        while True:
            client = pubsub = None
            try:
                client = self._client_factory()
                pubsub = client.pubsub()
                await pubsub.subscribe(self._channel)
                self.connected = True
                self._settled.set()
                delay = self._backoff_start_s
                log.info("listening on redis channel %s", self._channel)
                while True:
                    message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=self._poll_s)
                    if message is not None:
                        self._fan_out(message["data"])
            except RedisError as err:
                log.warning("redis feed lost (%s); retrying in %.0f s", type(err).__name__, delay)
            except Exception:
                log.exception("redis feed failed unexpectedly; retrying in %.0f s", delay)
            finally:
                self.connected = False
                self._settled.set()
                await _close_quietly(pubsub, client)
            self._close_all(TRY_AGAIN_LATER, "realtime feed lost")
            await self._sleep(delay)
            delay = min(delay * 2, self._backoff_max_s)

    def _fan_out(self, raw) -> None:
        try:
            event = parse_event(raw)
        except (ValueError, TypeError) as err:
            log.warning("dropped an invalid message from redis: %s", str(err).splitlines()[0])
            return
        text = event.model_dump_json()
        for subscription in list(self._clients):
            if not subscription._push(text):
                subscription._close(TRY_AGAIN_LATER, "too slow")
                self._clients.discard(subscription)
                log.warning("closed a client that could not keep up")

    def _close_all(self, code: int, reason: str) -> None:
        for subscription in self._clients:
            subscription._close(code, reason)
        self._clients.clear()


async def _close_quietly(*things) -> None:
    for thing in things:
        if thing is None:
            continue
        try:
            await thing.aclose()
        except Exception:
            log.debug("error while closing the redis connection", exc_info=True)