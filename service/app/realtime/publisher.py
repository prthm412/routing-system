"""Publishes events to Redis pub/sub. Publishing never raises and never waits long:
   a dead Redis must not slow down or crash the simulation."""

import logging
import time
from collections.abc import Callable

import redis
from redis.exceptions import RedisError

from app.config import Settings
from app.schemas.events import Event

log = logging.getLogger(__name__)

# The simulation ticks once a second, so one publish may not block longer than that.
PUBLISH_TIMEOUT_S = 1.0
# After a failure, events are dropped (not queued, never slept on) for this long.
PAUSE_AFTER_FAILURE_S = 5.0


class EventPublisher:
    def __init__(
        self,
        client,
        channel: str,
        pause_s: float = PAUSE_AFTER_FAILURE_S,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._client = client
        self._channel = channel
        self._pause_s = pause_s
        self._clock = clock
        # Called from several threads. A race here is harmless: the worst case is one
        # extra attempt, or a counter that is off by one.
        self._paused_until = 0.0
        self._failing = False
        self.dropped = 0

    @classmethod
    def from_settings(cls, settings: Settings) -> "EventPublisher":
        # from_url does not connect, so the app starts even when Redis is down
        client = redis.Redis.from_url(
            settings.redis_url,
            socket_connect_timeout=PUBLISH_TIMEOUT_S,
            socket_timeout=PUBLISH_TIMEOUT_S,
        )
        return cls(client, settings.redis_channel)

    def publish(self, event: Event) -> bool:
        """Send one event. True if Redis took it, False if it was dropped. Never raises."""
        now = self._clock()
        if now < self._paused_until:
            self.dropped += 1
            return False
        try:
            self._client.publish(self._channel, event.model_dump_json())
        except RedisError as err:
            self._paused_until = now + self._pause_s
            self._failing = True
            self.dropped += 1
            log.warning(
                "redis unavailable (%s); dropping events for %.0f s", type(err).__name__, self._pause_s
            )
            return False
        except Exception:
            # a bug, not an outage: no pause, but it must not reach the caller either
            self.dropped += 1
            log.exception("event could not be published; dropped")
            return False
        if self._failing:
            self._failing = False
            log.info("redis publishing recovered")
        return True
    
    def ping(self) -> bool:
        """Does Redis answer? For /health. Same short timeouts as publishing; a Redis problem
           gives False, never an exception, and never pauses publishing."""
        try:
            return bool(self._client.ping())
        except RedisError:
            return False
        
    def close(self) -> None:
        self._client.close()