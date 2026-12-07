"""Tells listeners that a delivery exists. Used by the request generator and POST /deliveries."""

import logging
import uuid

from sqlalchemy.orm import Session, sessionmaker

from app.models import Delivery
from app.realtime.publisher import EventPublisher
from app.schemas.events import delivery_update_event

log = logging.getLogger(__name__)


def announce_delivery(
    session_factory: sessionmaker[Session], delivery_id: uuid.UUID, publisher: EventPublisher | None
) -> None:
    """Publish a delivery_update with the delivery's stored status (a new one is `assigned`).
       Reads the committed row, so call it after create_delivery has returned.
       `publisher=None` does nothing. Never raises: the delivery already exists."""
    if publisher is None:
        return
    try:
        with session_factory() as session:
            delivery = session.get(Delivery, delivery_id)
            if delivery is None:
                log.warning("delivery %s not found; not announced", delivery_id)
                return
            event = delivery_update_event(delivery.id, delivery.vehicle_id, delivery.status)
        publisher.publish(event)
    except Exception:
        log.exception("could not announce delivery %s", delivery_id)