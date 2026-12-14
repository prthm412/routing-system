"""How fast a simulated car drives: the base speed, slowed by New York rush hours and by
   a per-trip wobble. This is a rule we wrote for the simulation, not observed traffic (ADR 0007)."""

import hashlib
import math
from datetime import datetime
from zoneinfo import ZoneInfo

NEW_YORK = ZoneInfo("America/New_York")

# (centre hour, width in hours, share of speed lost at the centre)
RUSH_HOURS = (
    (8.5, 1.5, 0.40),
    (17.5, 1.75, 0.45),
)

# Every trip drives between 80% and 120% of the time-of-day speed
TRIP_SPREAD = 0.20


def local_hour(moment: datetime) -> float:
    """Hour of day in New York as a fraction: 17.5 means 5:30 pm."""
    if moment.tzinfo is None:
        raise ValueError("moment must have a timezone")
    local = moment.astimezone(NEW_YORK)
    return local.hour + local.minute / 60 + local.second / 3600


def time_of_day_factor(moment: datetime) -> float:
    """Share of the base speed the roads allow at this moment: 1.0 when clear, lower in rush hours."""
    hour = local_hour(moment)
    lost = 0.0
    for centre, width, loss in RUSH_HOURS:
        lost += loss * math.exp(-0.5 * ((hour - centre) / width) ** 2)
    return 1.0 - lost


def trip_factor(seed: int, trip_key: str) -> float:
    """This trip's own traffic luck. The same seed and trip_key always give the same number."""
    digest = hashlib.sha256(f"{seed}:{trip_key}".encode()).digest()
    unit = int.from_bytes(digest[:8], "big") / 2**64    # 0 <= unit < 1
    return 1.0 - TRIP_SPREAD + 2 * TRIP_SPREAD * unit


def pace(moment: datetime, seed: int, trip_key: str) -> float:
    """What to multiply the base speed by right now, for this trip."""
    return time_of_day_factor(moment) * trip_factor(seed, trip_key)