import threading

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.api import ws
from app.realtime.hub import Refused, Subscription


class FakeHub:
    """Same contract as FleetHub, without Redis: subscribe() hands out a mailbox."""

    def __init__(self, messages=(), refuse=None):
        self.messages = list(messages)
        self.refuse = refuse
        self.calls = []
        self.subscriptions = []

    def subscribe(self):
        self.calls.append("subscribe")
        if self.refuse is not None:
            raise Refused(self.refuse)
        subscription = Subscription(100)
        for text in self.messages:
            subscription._push(text)
        self.subscriptions.append(subscription)
        return subscription

    def unsubscribe(self, subscription):
        self.calls.append("unsubscribe")


def _client(hub):
    """The route on its own, plus an event that is set when the route has finished.
       The test client cancels the app the moment its `with` block ends, so a test
       waits for `done` first or it could cut the route off in the middle of tidying up."""
    app = FastAPI()
    app.state.hub = hub
    app.include_router(ws.router)
    done = threading.Event()

    async def watched(scope, receive, send):
        try:
            await app(scope, receive, send)
        finally:
            if scope["type"] == "websocket":
                done.set()

    return TestClient(watched), done  # use it with `with`: client.portal is the app's event loop


def test_a_client_gets_what_the_hub_hands_it_in_order():
    hub = FakeHub(messages=["one", "two", "three"])
    client, done = _client(hub)
    with client, client.websocket_connect("/ws/fleet") as socket:
        got = [socket.receive_text() for _ in range(3)]
        socket.close()
        assert done.wait(2)
    assert got == ["one", "two", "three"]


@pytest.mark.parametrize(
    "code, reason",
    [(1013, "too slow"), (1013, "realtime feed lost"), (1001, "server shutting down")],
)
def test_when_the_hub_closes_a_client_the_socket_closes_with_the_same_code_and_reason(code, reason):
    hub = FakeHub(messages=["first"])
    client, done = _client(hub)
    with client, client.websocket_connect("/ws/fleet") as socket:
        assert socket.receive_text() == "first"
        client.portal.call(hub.subscriptions[0]._close, code, reason)
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_text()
        assert done.wait(2)
    assert (closed.value.code, closed.value.reason) == (code, reason)
    assert hub.calls == ["subscribe", "unsubscribe"]


@pytest.mark.parametrize("reason", ["too many clients", "realtime feed unavailable"])
def test_a_refused_client_is_accepted_then_closed_with_1013_and_the_reason(reason):
    hub = FakeHub(refuse=reason)
    client, done = _client(hub)
    with client, client.websocket_connect("/ws/fleet") as socket:
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_text()
        assert done.wait(2)
    assert (closed.value.code, closed.value.reason) == (1013, reason)
    assert hub.calls == ["subscribe"]  # never joined, so nothing to unsubscribe


def test_a_client_that_leaves_is_unsubscribed():
    hub = FakeHub(messages=["first"])
    client, done = _client(hub)
    with client, client.websocket_connect("/ws/fleet") as socket:
        assert socket.receive_text() == "first"
        socket.close()
        assert done.wait(2)
    assert hub.calls == ["subscribe", "unsubscribe"]


def test_what_a_client_sends_is_ignored_and_the_stream_keeps_working():
    hub = FakeHub(messages=["first"])
    event_like = '{"type": "position", "data": {}, "ts": "2026-12-02T10:00:00.000Z"}'
    client, done = _client(hub)
    with client, client.websocket_connect("/ws/fleet") as socket:
        assert socket.receive_text() == "first"
        socket.send_text("hello")
        socket.send_text(event_like)
        socket.send_bytes(b"\x00\x01")
        client.portal.call(hub.subscriptions[0]._push, "second")
        assert socket.receive_text() == "second"  # still open, still receiving
        socket.close()
        assert done.wait(2)
    assert hub.calls == ["subscribe", "unsubscribe"]  # the route used nothing else