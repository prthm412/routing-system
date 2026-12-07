import { describe, expect, it } from "vitest";
import type { Delivery, DeliveryStatus, FleetEvent, Vehicle, VehicleStatus } from "../types/api";
import {
  activeDeliveries,
  applyDeliveries,
  applyEvent,
  applySnapshot,
  deliveryForVehicle,
  dropDelivery,
  emptyFleet,
  staleActiveIds,
  unknownDeliveryId,
} from "./fleetState";

const TS = "2026-12-07T10:00:00.000Z";

function car(id: string, status: VehicleStatus = "idle", lat = 40.73, lon = -73.99): Vehicle {
  return { id, position: { lat, lon }, status };
}

function job(id: string, vehicleId: string, status: DeliveryStatus = "assigned"): Delivery {
  return {
    id,
    status,
    vehicle_id: vehicleId,
    pickup: { lat: 40.73, lon: -73.99 },
    dropoff: { lat: 40.74, lon: -73.98 },
    eta: null,
    legs: [],
  };
}

function moved(vehicle: Vehicle): FleetEvent {
  return { type: "position", data: vehicle, ts: TS };
}

function update(id: string, vehicleId: string, status: DeliveryStatus): FleetEvent {
  return { type: "delivery_update", data: { id, vehicle_id: vehicleId, status }, ts: TS };
}

function withJobs(...jobs: Delivery[]) {
  return applySnapshot(emptyFleet, { vehicles: [], deliveries: jobs });
}

describe("applySnapshot", () => {
  it("loads cars and deliveries by id", () => {
    const state = applySnapshot(emptyFleet, { vehicles: [car("c1"), car("c2")], deliveries: [job("d1", "c1")] });
    expect(Object.keys(state.vehicles)).toEqual(["c1", "c2"]);
    expect(state.deliveries["d1"].vehicle_id).toBe("c1");
  });
});

describe("position events", () => {
  it("a later position replaces the car's position and status", () => {
    const start = applySnapshot(emptyFleet, { vehicles: [car("c1", "to_pickup", 40.73, -73.99)], deliveries: [] });
    const next = applyEvent(start, moved(car("c1", "to_dropoff", 40.74, -73.98)));
    expect(next.vehicles["c1"]).toEqual(car("c1", "to_dropoff", 40.74, -73.98));
  });

  it("a position for a car we have not seen adds it", () => {
    const next = applyEvent(emptyFleet, moved(car("c9", "to_pickup")));
    expect(next.vehicles["c9"].status).toBe("to_pickup");
  });
});

describe("delivery updates", () => {
  it("moves a known delivery forward", () => {
    let state = withJobs(job("d1", "c1", "assigned"));
    state = applyEvent(state, update("d1", "c1", "picked_up"));
    expect(state.deliveries["d1"].status).toBe("picked_up");
    state = applyEvent(state, update("d1", "c1", "delivered"));
    expect(state.deliveries["d1"].status).toBe("delivered");
  });

  it("never moves a delivery backward", () => {
    const state = withJobs(job("d1", "c1", "picked_up"));
    expect(applyEvent(state, update("d1", "c1", "assigned")).deliveries["d1"].status).toBe("picked_up");
  });

  it("changes nothing for a delivery we do not know", () => {
    const state = withJobs(job("d1", "c1"));
    expect(applyEvent(state, update("zzz", "c1", "picked_up"))).toEqual(state);
  });

  it("ignores agent messages", () => {
    const state = withJobs(job("d1", "c1"));
    const message: FleetEvent = { type: "agent_message", data: { text: "hi" }, ts: TS };
    expect(applyEvent(state, message)).toEqual(state);
  });

  it("leaves the old state untouched", () => {
    const before = applySnapshot(emptyFleet, { vehicles: [car("c1", "to_pickup", 40.73, -73.99)], deliveries: [] });
    const after = applyEvent(before, moved(car("c1", "to_dropoff", 40.74, -73.98)));
    expect(after).not.toBe(before);
    expect(before.vehicles["c1"].position).toEqual({ lat: 40.73, lon: -73.99 });
  });
});

describe("unknownDeliveryId", () => {
  it("names the delivery of an update we do not know", () => {
    expect(unknownDeliveryId(emptyFleet, update("d7", "c1", "assigned"))).toBe("d7");
  });

  it("is null for a known delivery or a position event", () => {
    const state = withJobs(job("d1", "c1"));
    expect(unknownDeliveryId(state, update("d1", "c1", "picked_up"))).toBeNull();
    expect(unknownDeliveryId(state, moved(car("c1")))).toBeNull();
  });
});

describe("applyDeliveries", () => {
  it("keeps the further status when the snapshot is behind", () => {
    const state = withJobs(job("d1", "c1", "picked_up"));
    expect(applyDeliveries(state, [job("d1", "c1", "assigned")]).deliveries["d1"].status).toBe("picked_up");
  });
});

describe("staleActiveIds", () => {
  it("lists active deliveries the snapshot no longer has", () => {
    const state = withJobs(job("d1", "c1"), job("d2", "c2", "picked_up"), job("d3", "c3", "delivered"));
    expect(staleActiveIds(state, [job("d1", "c1")])).toEqual(["d2"]);
  });
});

describe("selectors", () => {
  it("activeDeliveries drops delivered ones and orders by id", () => {
    const state = withJobs(job("d3", "c3"), job("d1", "c1"), job("d2", "c2", "delivered"));
    expect(activeDeliveries(state).map((d) => d.id)).toEqual(["d1", "d3"]);
  });

  it("deliveryForVehicle finds the car's active delivery", () => {
    const state = withJobs(job("old", "c1", "delivered"), job("new", "c1", "assigned"));
    expect(deliveryForVehicle(state, "c1")?.id).toBe("new");
  });
});

describe("dropDelivery", () => {
  it("removes one delivery and leaves the others", () => {
    const state = withJobs(job("d1", "c1"), job("d2", "c2"));
    expect(Object.keys(dropDelivery(state, "d1").deliveries)).toEqual(["d2"]);
  });
});