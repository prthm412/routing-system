# 0004: Fleet simulation and synthetic requests

Status: accepted

## Context
Vehicles have to move and customers have to arrive for the demo. All of this is simulated. Nothing here is observed traffic or real customers.

## Decision
- The simulation runs inside the FastAPI process as asyncio background tasks. It only starts when `SIMULATION_ENABLED=true`. The default is off, so tests and ad-hoc shells never start it.
- One tick per second with a fixed step (`SIM_TICK_S`), not measured time. Tests never sleep and runs repeat.
- Constant speed of 12.0 m/s, about 43 km/h (`VEHICLE_SPEED_MPS`). I picked it so the cars visibly move. It is not measured and not New York traffic.
- Progress is counted in route meters and stored in the database (`vehicles.leg_progress_m`, migration 0002). Each tick reads, moves and writes, so a restart continues mid-leg. A car's position is the same fraction along the stored route line, and a leg ends exactly on its last node.
- When a pickup leg finishes, the delivery becomes `picked_up` and the vehicle `to_dropoff`. When the dropoff leg finishes, the delivery becomes `delivered` and the vehicle `idle`, on the node. Each vehicle moves in its own transaction, so one failing vehicle does not stop the others. Idle vehicles are never touched, so the claim from 0003 is unchanged.
- The request generator is seeded. It picks two random graph nodes and calls the same `create_delivery` path as the API. Any domain error (for example `no_idle_vehicle`) is logged and the request is skipped. Any other error is logged and the loop keeps going. There is no waiting queue.
- Only one simulator may run. It takes a PostgreSQL advisory lock at startup and releases it at shutdown. A second process logs that another one runs it, and its API still starts.

## Tuning (from one real run)
- With a request every 20 to 60 s: 22 requests in about 16 minutes, 10 accepted and 12 skipped (55%) because every car was busy.
- One delivery was roughly 6 km, about 8 minutes at 12 m/s, so 5 cars cannot keep up with that pace.
- The default is now a request every 90 to 180 s. It has not been measured yet at the new interval.

## Consequences
- With constant speed, trip time is just distance divided by speed. The Phase 7 ETA model has little to learn unless speed varies. That is not decided yet.
- Only idle cars are exactly on a node. Cars on the move are somewhere along a straight-segment route line (see 0003).
- There is no time-scale setting. Raising the speed means changing `VEHICLE_SPEED_MPS`.