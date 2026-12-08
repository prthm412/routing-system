import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FleetState } from "../state/fleetState";
import type { Delivery, DeliveryStatus, Vehicle, VehicleStatus } from "../types/api";
import { ApiError } from "./errors";
import { BACKOFF_MAX_MS, describeClose, fleetSocketUrl, nextBackoff, startFleetConnection } from "./fleetSocket";
import type { Connection } from "./fleetSocket";

const TS = "2026-12-07T10:00:00.123Z";

class FakeSocket {
  url: string;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: unknown }) => void) | null = null;
  onclose: ((close: { code: number; reason: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
  }

  close(): void {
    this.closed = true;
  }

  open(): void {
    this.onopen?.();
  }

  receive(body: object | string): void {
    this.onmessage?.({ data: typeof body === "string" ? body : JSON.stringify(body) });
  }

  drop(reason = "", code = 1013): void {
    this.onclose?.({ code, reason });
  }
}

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

function moved(vehicle: Vehicle) {
  return { type: "position", data: vehicle, ts: TS };
}

function update(id: string, vehicleId: string, status: DeliveryStatus) {
  return { type: "delivery_update", data: { id, vehicle_id: vehicleId, status }, ts: TS };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const notFound = new ApiError("unknown", "unexpected response 404", 404);
const unreachable = new ApiError("network", "could not reach the server", 0);

const getVehicles = vi.fn<() => Promise<Vehicle[]>>();
const getActiveDeliveries = vi.fn<() => Promise<Delivery[]>>();
const getDelivery = vi.fn<(id: string) => Promise<Delivery>>();

let sockets: FakeSocket[];
let states: FleetState[];
let connections: Connection[];
let visible: (() => void) | null;

function start() {
  return startFleetConnection({
    url: "ws://test/ws/fleet",
    openSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    api: { getVehicles, getActiveDeliveries, getDelivery },
    onState: (state) => states.push(state),
    onConnection: (connection) => connections.push(connection),
    onVisible: (callback) => {
      visible = callback;
      return () => {
        visible = null;
      };
    },
  });
}

// lets promises that are already settled run, without moving the clock
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
}

// start, open the socket, load a snapshot: the loop is live
async function goLive(vehicles: Vehicle[] = [car("c1")], deliveries: Delivery[] = []) {
  getVehicles.mockResolvedValue(vehicles);
  getActiveDeliveries.mockResolvedValue(deliveries);
  const stop = start();
  sockets[0].open();
  await settle();
  return stop;
}

function lastState(): FleetState {
  return states[states.length - 1];
}

function lastConnection(): Connection {
  return connections[connections.length - 1];
}

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  states = [];
  connections = [];
  visible = null;
  getVehicles.mockReset();
  getActiveDeliveries.mockReset();
  getDelivery.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("helpers", () => {
  it("fleetSocketUrl is ws on http and wss on https", () => {
    expect(fleetSocketUrl({ protocol: "http:", host: "localhost:5173" })).toBe("ws://localhost:5173/ws/fleet");
    expect(fleetSocketUrl({ protocol: "https:", host: "conduit.example.com" })).toBe(
      "wss://conduit.example.com/ws/fleet",
    );
  });

  it("nextBackoff doubles and stops at the cap", () => {
    expect(nextBackoff(1_000)).toBe(2_000);
    expect(nextBackoff(20_000)).toBe(BACKOFF_MAX_MS);
    expect(nextBackoff(BACKOFF_MAX_MS)).toBe(BACKOFF_MAX_MS);
  });

  it("describeClose keeps the server's reason and names a silent drop", () => {
    expect(describeClose("too slow")).toBe("too slow");
    expect(describeClose("")).toBe("connection lost");
  });
});

describe("opening and the first snapshot", () => {
  it("opens the socket first and asks for the snapshot only once it is open", async () => {
    getVehicles.mockResolvedValue([]);
    getActiveDeliveries.mockResolvedValue([]);
    start();
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe("ws://test/ws/fleet");
    expect(getVehicles).not.toHaveBeenCalled();
    sockets[0].open();
    await settle();
    expect(getVehicles).toHaveBeenCalledTimes(1);
    expect(getActiveDeliveries).toHaveBeenCalledTimes(1);
  });

  it("stays connecting and publishes nothing until the snapshot is in, then goes live", async () => {
    const snapshot = deferred<Vehicle[]>();
    getVehicles.mockReturnValue(snapshot.promise);
    getActiveDeliveries.mockResolvedValue([]);
    start();
    sockets[0].open();
    await settle();
    expect(connections).toEqual([{ status: "connecting", reason: null }]);
    expect(states).toHaveLength(0);
    snapshot.resolve([car("c1")]);
    await settle();
    expect(lastConnection()).toEqual({ status: "live", reason: null });
    expect(Object.keys(lastState().vehicles)).toEqual(["c1"]);
  });

  it("applies the events that arrived during the snapshot on top of it", async () => {
    const snapshot = deferred<Vehicle[]>();
    getVehicles.mockReturnValue(snapshot.promise);
    getActiveDeliveries.mockResolvedValue([]);
    start();
    sockets[0].open();
    sockets[0].receive(moved(car("c1", "to_pickup", 40.74, -73.98)));
    await settle();
    expect(states).toHaveLength(0);
    snapshot.resolve([car("c1", "idle", 40.73, -73.99)]);
    await settle();
    expect(lastState().vehicles["c1"]).toEqual(car("c1", "to_pickup", 40.74, -73.98));
  });

  it("gives up on a connection whose first snapshot fails, closes it and tries again", async () => {
    getVehicles.mockRejectedValue(unreachable);
    getActiveDeliveries.mockResolvedValue([]);
    start();
    sockets[0].open();
    await settle();
    expect(sockets[0].closed).toBe(true);
    expect(lastConnection()).toEqual({ status: "reconnecting", reason: "could not reach the server" });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(2);
  });
});

describe("live events", () => {
  it("applies a position at once", async () => {
    await goLive([car("c1", "idle", 40.73, -73.99)]);
    sockets[0].receive(moved(car("c1", "to_pickup", 40.74, -73.98)));
    expect(lastState().vehicles["c1"].position).toEqual({ lat: 40.74, lon: -73.98 });
  });

  it("fetches a delivery it has never heard of, and only once at a time", async () => {
    await goLive([car("c1")], []);
    getDelivery.mockResolvedValue(job("d1", "c1"));
    sockets[0].receive(update("d1", "c1", "assigned"));
    sockets[0].receive(update("d1", "c1", "picked_up"));
    await settle();
    expect(getDelivery).toHaveBeenCalledTimes(1);
    expect(getDelivery).toHaveBeenCalledWith("d1");
    expect(lastState().deliveries["d1"].vehicle_id).toBe("c1");
  });

  it("ignores a message that is not a known event", async () => {
    await goLive();
    const before = states.length;
    sockets[0].receive("not json");
    sockets[0].receive({ type: "teleport", data: {}, ts: TS });
    expect(states).toHaveLength(before);
  });
});

describe("what a snapshot says about deliveries", () => {
  it("forgets a delivery we hold that the API says does not exist", async () => {
    await goLive([car("c1")], [job("d1", "c1")]);
    getActiveDeliveries.mockResolvedValue([]);
    getDelivery.mockRejectedValue(notFound);
    visible?.();
    await settle();
    expect(lastState().deliveries).toEqual({});
  });

  it("takes the newer status of a delivery that is no longer listed", async () => {
    await goLive([car("c1")], [job("d1", "c1", "picked_up")]);
    getActiveDeliveries.mockResolvedValue([]);
    getDelivery.mockResolvedValue(job("d1", "c1", "delivered"));
    visible?.();
    await settle();
    expect(lastState().deliveries["d1"].status).toBe("delivered");
  });
});

describe("refreshing", () => {
  it("refreshes every 30 seconds and the newest snapshot wins", async () => {
    await goLive([car("c1", "idle", 40.73, -73.99)]);
    getVehicles.mockResolvedValue([car("c1", "idle", 40.75, -73.97)]);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(getVehicles).toHaveBeenCalledTimes(2);
    expect(lastState().vehicles["c1"].position).toEqual({ lat: 40.75, lon: -73.97 });
  });

  it("refreshes when the tab becomes visible again", async () => {
    await goLive();
    visible?.();
    await settle();
    expect(getVehicles).toHaveBeenCalledTimes(2);
  });

  it("keeps an event that arrives while a refresh is on its way", async () => {
    await goLive([car("c1", "idle", 40.73, -73.99)]);
    const snapshot = deferred<Vehicle[]>();
    getVehicles.mockReturnValue(snapshot.promise);
    visible?.();
    sockets[0].receive(moved(car("c1", "to_pickup", 40.74, -73.98)));
    expect(lastState().vehicles["c1"].position).toEqual({ lat: 40.74, lon: -73.98 });
    snapshot.resolve([car("c1", "idle", 40.73, -73.99)]); // older than the event
    await settle();
    expect(lastState().vehicles["c1"].position).toEqual({ lat: 40.74, lon: -73.98 });
  });

  it("a failed refresh keeps the connection and what we know", async () => {
    await goLive([car("c1")]);
    getVehicles.mockRejectedValue(unreachable);
    visible?.();
    await settle();
    expect(lastConnection()).toEqual({ status: "live", reason: null });
    expect(sockets).toHaveLength(1);
    expect(Object.keys(lastState().vehicles)).toEqual(["c1"]);
  });
});

describe("losing the connection", () => {
  it("shows the close reason and reconnects after one second with a fresh snapshot", async () => {
    await goLive();
    sockets[0].drop("too slow");
    expect(lastConnection()).toEqual({ status: "reconnecting", reason: "too slow" });
    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);
    sockets[1].open();
    await settle();
    expect(getVehicles).toHaveBeenCalledTimes(2);
    expect(lastConnection()).toEqual({ status: "live", reason: null });
  });

  it("waits twice as long after each failure, up to 30 seconds", async () => {
    start();
    for (const wait of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]) {
      const count = sockets.length;
      sockets[count - 1].drop();
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(sockets).toHaveLength(count);
      await vi.advanceTimersByTimeAsync(1);
      expect(sockets).toHaveLength(count + 1);
    }
  });

  it("does not call a connection healthy when it dies at once", async () => {
    getVehicles.mockResolvedValue([]);
    getActiveDeliveries.mockResolvedValue([]);
    start();
    sockets[0].open();
    await settle();
    sockets[0].drop("too many clients");
    await vi.advanceTimersByTimeAsync(1_000);
    sockets[1].open();
    await settle();
    sockets[1].drop("too many clients");
    await vi.advanceTimersByTimeAsync(1_999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(3);
  });

  it("starts with the short wait again after a connection that stayed up", async () => {
    await goLive();
    sockets[0].drop();
    await vi.advanceTimersByTimeAsync(1_000);
    sockets[1].open();
    await settle();
    await vi.advanceTimersByTimeAsync(15_000);
    sockets[1].drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(3);
  });

  it("ignores a snapshot that arrives after its connection died", async () => {
    const late = deferred<Vehicle[]>();
    getVehicles.mockReturnValue(late.promise);
    getActiveDeliveries.mockResolvedValue([]);
    start();
    sockets[0].open();
    sockets[0].drop("realtime feed lost");
    late.resolve([car("c1")]);
    await settle();
    expect(connections.some((connection) => connection.status === "live")).toBe(false);
    expect(states).toHaveLength(0);
  });
});

describe("stopping", () => {
  it("closes the socket, stops the timers and the tab listener, and never reconnects", async () => {
    const stop = await goLive();
    stop();
    expect(sockets[0].closed).toBe(true);
    expect(visible).toBeNull();
    sockets[0].drop("server shutting down");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sockets).toHaveLength(1);
    expect(getVehicles).toHaveBeenCalledTimes(1);
  });

  it("publishes nothing when stopped before the snapshot came back", async () => {
    const snapshot = deferred<Vehicle[]>();
    getVehicles.mockReturnValue(snapshot.promise);
    getActiveDeliveries.mockResolvedValue([]);
    const stop = start();
    sockets[0].open();
    stop();
    snapshot.resolve([car("c1")]);
    await settle();
    expect(states).toHaveLength(0);
    expect(lastConnection()).toEqual({ status: "connecting", reason: null });
  });
});