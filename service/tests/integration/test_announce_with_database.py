import logging
import uuid

from sqlalchemy.orm import Session

from app.core.assignment import create_delivery
from app.db.session import create_session_factory
from app.realtime.announce import announce_delivery
from app.schemas.events import DeliveryUpdateEvent
from app.schemas.geo import Point

LOGGER = "app.realtime.announce"


def _point(city, node):
    lat, lon = city.coordinates([node])[0]
    return Point(lat=lat, lon=lon)


class BrokenPublisher:
    def publish(self, event):
        raise RuntimeError("boom")


def test_a_new_delivery_is_announced_as_assigned(clean_db, place_vehicle, city, recorder):
    vehicle = place_vehicle(0)
    with Session(clean_db) as s:
        delivery_id = create_delivery(s, city, _point(city, 1), _point(city, 3), 300.0)
    announce_delivery(create_session_factory(clean_db), delivery_id, recorder)
    [event] = recorder.events
    assert isinstance(event, DeliveryUpdateEvent)
    assert (event.data.id, event.data.vehicle_id, event.data.status) == (
        delivery_id, vehicle, "assigned",
    )


def test_an_unknown_delivery_is_logged_and_nothing_is_published(clean_db, recorder, caplog):
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        announce_delivery(create_session_factory(clean_db), uuid.uuid4(), recorder)
    assert recorder.events == []
    assert "not found" in caplog.text


def test_a_failing_publisher_is_logged_and_never_raised(
    clean_db, place_vehicle, city, caplog
):
    place_vehicle(0)
    with Session(clean_db) as s:
        delivery_id = create_delivery(s, city, _point(city, 1), _point(city, 3), 300.0)
    with caplog.at_level(logging.ERROR, logger=LOGGER):
        announce_delivery(create_session_factory(clean_db), delivery_id, BrokenPublisher())
    assert "could not announce" in caplog.text


def test_no_publisher_means_nothing_happens(clean_db):
    assert announce_delivery(create_session_factory(clean_db), uuid.uuid4(), None) is None