"""WebSocket /ws/fleet: a read-only stream of fleet events.

A client opens this socket first and keeps what arrives, then fetches the snapshot from
REST (GET /vehicles, GET /deliveries/{id}), then applies what it kept. Redis pub/sub is
not durable, so a client that reconnects must fetch the snapshot again."""

import asyncio
import contextlib
import logging

from fastapi import APIRouter, WebSocket

from app.realtime.hub import TRY_AGAIN_LATER, Refused, Subscription

log = logging.getLogger(__name__)

router = APIRouter()


@router.websocket("/ws/fleet")
async def fleet(websocket: WebSocket) -> None:
    hub = websocket.app.state.hub
    await websocket.accept()
    try:
        subscription = hub.subscribe()
    except Refused as refused:
        # accepted first, so the browser can read the close code and reason
        with contextlib.suppress(Exception):
            await websocket.close(code=TRY_AGAIN_LATER, reason=refused.reason)
        return
    try:
        await _relay(websocket, subscription)
    finally:
        hub.unsubscribe(subscription)


async def _relay(websocket: WebSocket, subscription: Subscription) -> None:
    sender = asyncio.create_task(_send(websocket, subscription))
    receiver = asyncio.create_task(_ignore_incoming(websocket))
    try:
        await asyncio.wait({sender, receiver}, return_when=asyncio.FIRST_COMPLETED)
    finally:
        sender.cancel()
        receiver.cancel()
        results = await asyncio.gather(sender, receiver, return_exceptions=True)
    if isinstance(results[0], Exception):
        log.info("lost a client while sending: %s", type(results[0]).__name__)


async def _send(websocket: WebSocket, subscription: Subscription) -> None:
    while (text := await subscription.next()) is not None:
        await websocket.send_text(text)
    # the hub closed this client (too slow, feed lost, shutting down)
    with contextlib.suppress(Exception):
        await websocket.close(code=subscription.close_code, reason=subscription.close_reason)


async def _ignore_incoming(websocket: WebSocket) -> None:
    """Read-only: whatever the client sends is thrown away. Reading is how we notice it left."""
    while True:
        message = await websocket.receive()
        if message["type"] == "websocket.disconnect":
            return