import json
import uuid
from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.models import DeliveryStatus, VehicleStatus
from app.schemas.events import (
    AgentMessageEvent, DeliveryUpdateData, DeliveryUpdateEvent, PositionData, PositionEvent,
    delivery_update_event, parse_event, position_event, utc_now,
)
from app.schemas.geo import Point

VID = uuid.UUID("11111111-1111-1111-1111-111111111111")
DID = uuid.UUID("22222222-2222-2222-2222-222222222222")
TS = datetime(2026, 12, 2, 10, 0, 0, 123000, tzinfo=UTC)

POSITION_DATA = {"id": str(VID), "position": {"lat": 40.75, "lon": -73.99}, "status": "to_pickup"}
DELIVERY_DATA = {"id": str(DID), "vehicle_id": str(VID), "status": "picked_up"}


def _raw(type_="position", data=POSITION_DATA, **overrides):
    body = {"type": type_, "data": data, "ts": "2026-12-02T10:00:00.000Z"}
    body.update(overrides)
    return json.dumps(body)


def _position():
    return PositionEvent(
        ts=TS, data=PositionData(id=VID, position=Point(lat=40.75, lon=-73.99), status="to_pickup")
    )


def _delivery_update():
    return DeliveryUpdateEvent(
        ts=TS, data=DeliveryUpdateData(id=DID, vehicle_id=VID, status="picked_up")
    )


def test_position_json_is_pinned():
    assert json.loads(_position().model_dump_json()) == {
        "type": "position",
        "data": POSITION_DATA,
        "ts": "2026-12-02T10:00:00.123Z",
    }


def test_delivery_update_json_is_pinned():
    assert json.loads(_delivery_update().model_dump_json()) == {
        "type": "delivery_update",
        "data": DELIVERY_DATA,
        "ts": "2026-12-02T10:00:00.123Z",
    }


def test_whole_seconds_still_print_milliseconds():
    event = PositionEvent(
        ts=datetime(2026, 12, 2, 10, 0, 0, tzinfo=UTC), data=_position().data
    )
    assert json.loads(event.model_dump_json())["ts"] == "2026-12-02T10:00:00.000Z"


def test_a_timestamp_with_an_offset_is_converted_to_utc():
    event = parse_event(_raw(ts="2026-12-02T15:30:00.500+05:30"))
    assert event.ts == datetime(2026, 12, 2, 10, 0, 0, 500000, tzinfo=UTC)
    assert json.loads(event.model_dump_json())["ts"] == "2026-12-02T10:00:00.500Z"


def test_a_naive_timestamp_is_rejected_when_building():
    with pytest.raises(ValidationError):
        PositionEvent(ts=datetime(2026, 12, 2, 10, 0, 0), data=_position().data)


@pytest.mark.parametrize(
    "event",
    [
        _position(),
        _delivery_update(),
        AgentMessageEvent(ts=TS, data={"text": "hi"}),
    ],
    ids=["position", "delivery_update", "agent_message"],
)
def test_an_event_survives_a_round_trip(event):
    assert parse_event(event.model_dump_json()) == event


def test_utc_now_is_in_utc_and_whole_milliseconds():
    now = utc_now()
    assert now.utcoffset().total_seconds() == 0
    assert now.microsecond % 1000 == 0


def test_position_event_builder():
    event = position_event(VID, 40.75, -73.99, "idle", ts=TS)
    assert event.type == "position"
    assert event.data.id == VID
    assert (event.data.position.lat, event.data.position.lon) == (40.75, -73.99)
    assert event.data.status is VehicleStatus.IDLE
    assert event.ts == TS


def test_delivery_update_event_builder():
    event = delivery_update_event(DID, VID, "delivered", ts=TS)
    assert event.type == "delivery_update"
    assert (event.data.id, event.data.vehicle_id) == (DID, VID)
    assert event.data.status is DeliveryStatus.DELIVERED
    assert event.ts == TS


BAD = {
    "not-json": "not json",
    "not-an-object": "[1, 2]",
    "empty": "{}",
    "unknown-type": _raw("teleport"),
    "no-ts": json.dumps({"type": "position", "data": POSITION_DATA}),
    "naive-ts": _raw(ts="2026-12-02T10:00:00"),
    "text-ts": _raw(ts="yesterday"),
    "extra-field": _raw(extra=1),
    "bad-vehicle-status": _raw(data={**POSITION_DATA, "status": "flying"}),
    "lat-out-of-range": _raw(data={**POSITION_DATA, "position": {"lat": 91, "lon": 0}}),
    "missing-position": _raw(data={"id": str(VID), "status": "idle"}),
    "extra-data-field": _raw(data={**POSITION_DATA, "speed": 3}),
    "bad-uuid": _raw(data={**POSITION_DATA, "id": "car-1"}),
    "bad-delivery-status": _raw("delivery_update", {**DELIVERY_DATA, "status": "lost"}),
    "position-data-on-a-delivery-update": _raw("delivery_update", POSITION_DATA),
    "agent-data-not-an-object": _raw("agent_message", 5),
    "data-is-null": _raw(data=None),
}


@pytest.mark.parametrize("raw", list(BAD.values()), ids=list(BAD))
def test_bad_messages_are_rejected(raw):
    with pytest.raises(ValueError):
        parse_event(raw)