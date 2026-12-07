# 0005: Real-time fleet events (Redis and WebSocket)

Status: accepted

## Context
A dashboard has to see cars move and deliveries change without polling. The events come from the simulation, which runs inside the FastAPI process, and go to browsers over a WebSocket. The live demo will run as one app instance behind HTTPS, with several visitors at once and one simulator.

## Decision
Messages
- One envelope for everything: `{type, data, ts}`. `type` is `position`, `delivery_update` or `agent_message`. The last one is reserved and nothing publishes it yet.
- `position` carries the fields of `GET /vehicles` (`id`, `position`, `status`). `delivery_update` carries `id`, `vehicle_id` and `status`. The names are the REST names.
- `ts` is required and always UTC. A custom serializer writes exactly three decimals and a trailing `Z` (`2026-12-02T10:00:00.123Z`), and a unit test pins the text. Unknown fields are rejected, so a typo cannot slip through.

Publishing
- Redis pub/sub on one channel (`REDIS_CHANNEL`). Redis is a new compose service with no volume and no published port, because pub/sub keeps nothing.
- Events are published after the database commit, never inside the transaction. A client is never told about a state the database does not have, and a failed commit publishes nothing.
- Publishing never raises and never waits longer than one second (connect and read timeouts), because it runs inside the one-second simulation tick. After a Redis error the publisher drops events (no queue, no sleeping) for 5 s and then tries again. Dropped events are counted and logged, and the cars keep moving.
- `POST /deliveries` and the request generator both announce a new delivery as `assigned`, after it is committed, through one helper that reads the committed row back. The car's `to_pickup` status arrives with its first position event.

Relaying
- One subscriber per process reads Redis and puts every valid message into a small queue for each client. `/ws/fleet` only reads its own client's queue, so a slow or broken client can only hurt itself. This is `realtime/hub.py`, an addition to the first sketch, which had only a publisher and a route.
- A client that falls 100 messages behind is closed with code 1013. A failed send ends only that client. A message that does not parse is dropped and logged, never forwarded.
- Redis is read in one-second polls with no socket timeout, plus a periodic ping of an idle connection. A quiet channel is normal, and a blocking read would never run the ping. If Redis goes away, every client is closed with 1013 and the hub reconnects, waiting 1 s and doubling up to 30 s. While it is down, a new client is accepted and closed at once with 1013 and a reason, so a browser can read why.
- The socket is read-only. Whatever a client sends is ignored and never reaches Redis. `WS_MAX_CLIENTS` (default 100) caps the number of clients; the next one is accepted and closed with 1013.
- The hub runs in every app instance, whether or not the simulation is enabled.

Clients
- Pub/sub is not durable: an event that arrives while a client is away, or while Redis is down, is gone. A client opens the WebSocket first and keeps what arrives, then fetches the snapshot from REST (`GET /vehicles`, `GET /deliveries/{id}`), then applies what it kept. For positions the latest wins. A delivery status only moves forward. After a reconnect it fetches the snapshot again, retrying with backoff.

Health
- `GET /health` also pings Redis, with the same one-second timeouts. With only Redis down it answers 200 and `"status": "degraded"`, because the REST API still works. With the database down it is still 503. The app starts and stops with Redis down.

Not chosen: Redis Streams or Kafka, because history and replay are not needed when a snapshot covers a missed event; publishing from inside the transaction; one Redis subscription per client.

## Consequences
- Missed events are not replayed. The REST snapshot is the only way to catch up.
- There is no list of active deliveries yet. A client that opens while a delivery is under way cannot tell which delivery a car serves, because `GET /vehicles` has no delivery id. The dashboard needs an endpoint for that.
- It is built and tested as one instance. The advisory lock already lets a second process serve the API without simulating, and each process would run its own hub on the same channel, but that has not been tested.
- Nothing here changes the open numbers: the speed and the request interval are still placeholders.