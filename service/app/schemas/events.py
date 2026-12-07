"""Messages on Redis and /ws/fleet: {type, data, ts}.
   The data fields reuse the REST names (VehicleOut, DeliveryOut)."""

import uuid
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_serializer, field_validator

from app.models import DeliveryStatus, VehicleStatus
from app.schemas.geo import Point


def utc_now() -> datetime:
    """Now in UTC, cut to whole milliseconds (the precision of the wire format)."""
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


class PositionData(BaseModel):
    """The same fields as VehicleOut."""
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    position: Point
    status: VehicleStatus


class DeliveryUpdateData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    vehicle_id: uuid.UUID
    status: DeliveryStatus


class _Envelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ts: datetime  # required, always UTC

    @field_validator("ts")
    @classmethod
    def _ts_needs_a_timezone(cls, ts: datetime) -> datetime:
        if ts.utcoffset() is None:
            raise ValueError("ts must carry a timezone")
        return ts.astimezone(UTC)

    @field_serializer("ts", when_used="json")
    def _ts_as_text(self, ts: datetime) -> str:
        return ts.isoformat(timespec="milliseconds").replace("+00:00", "Z")


class PositionEvent(_Envelope):
    type: Literal["position"] = "position"
    data: PositionData


class DeliveryUpdateEvent(_Envelope):
    type: Literal["delivery_update"] = "delivery_update"
    data: DeliveryUpdateData


class AgentMessageEvent(_Envelope):
    """Reserved: nothing publishes it yet. The shape of `data` is fixed when the agent exists."""
    type: Literal["agent_message"] = "agent_message"
    data: dict[str, Any]


Event = PositionEvent | DeliveryUpdateEvent | AgentMessageEvent
_event_adapter = TypeAdapter(Annotated[Event, Field(discriminator="type")])


def parse_event(raw: str | bytes) -> Event:
    """Check a raw message. Raises ValueError (pydantic's ValidationError is one) for bad JSON,
       an unknown type, wrong data, a missing ts or a ts without a timezone."""
    return _event_adapter.validate_json(raw)


def position_event(
    vehicle_id: uuid.UUID, lat: float, lon: float, status: str, ts: datetime | None = None
) -> PositionEvent:
    return PositionEvent(
        ts=ts or utc_now(),
        data=PositionData(id=vehicle_id, position=Point(lat=lat, lon=lon), status=status),
    )


def delivery_update_event(
    delivery_id: uuid.UUID, vehicle_id: uuid.UUID, status: str, ts: datetime | None = None
) -> DeliveryUpdateEvent:
    return DeliveryUpdateEvent(
        ts=ts or utc_now(),
        data=DeliveryUpdateData(id=delivery_id, vehicle_id=vehicle_id, status=status),
    )