import type { Delivery, DeliveryStatus, FleetEvent, Vehicle } from "../types/api";

export type FleetState = {
  vehicles: Record<string, Vehicle>;
  deliveries: Record<string, Delivery>;
};

export const emptyFleet: FleetState = { vehicles: {}, deliveries: {} };

// a delivery only ever moves forward, because events and snapshots can arrive in any order
const RANK: Record<DeliveryStatus, number> = { assigned: 0, picked_up: 1, delivered: 2 };

function furtherStatus(known: DeliveryStatus, incoming: DeliveryStatus): DeliveryStatus {
  return RANK[incoming] > RANK[known] ? incoming : known;
}

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  return Object.fromEntries(items.map((item): [string, T] => [item.id, item]));
}

// latest wins: the cars of a snapshot replace the ones we had
export function applyVehicles(state: FleetState, vehicles: Vehicle[]): FleetState {
  return { ...state, vehicles: byId(vehicles) };
}

// merges deliveries in, and keeps a status that is already further along
export function applyDeliveries(state: FleetState, deliveries: Delivery[]): FleetState {
  const merged = { ...state.deliveries };
  for (const incoming of deliveries) {
    const known: Delivery | undefined = merged[incoming.id];
    merged[incoming.id] = known
      ? { ...incoming, status: furtherStatus(known.status, incoming.status) }
      : incoming;
  }
  return { ...state, deliveries: merged };
}

// a delivery the API says does not exist (for example after a dev reset)
export function dropDelivery(state: FleetState, id: string): FleetState {
  const deliveries = { ...state.deliveries };
  delete deliveries[id];
  return { ...state, deliveries };
}

export function applySnapshot(
  state: FleetState,
  snapshot: { vehicles: Vehicle[]; deliveries: Delivery[] },
): FleetState {
  return applyDeliveries(applyVehicles(state, snapshot.vehicles), snapshot.deliveries);
}

export function applyEvent(state: FleetState, event: FleetEvent): FleetState {
  switch (event.type) {
    case "position":
      return { ...state, vehicles: { ...state.vehicles, [event.data.id]: event.data } };
    case "delivery_update": {
      const known: Delivery | undefined = state.deliveries[event.data.id];
      if (!known) {
        return state; // unknownDeliveryId tells the caller to fetch it
      }
      const status = furtherStatus(known.status, event.data.status);
      if (status === known.status) {
        return state;
      }
      return { ...state, deliveries: { ...state.deliveries, [known.id]: { ...known, status } } };
    }
    default:
      return state; // agent_message is reserved, nothing uses it yet
  }
}

// the id of a delivery an update talks about but we have no record of
export function unknownDeliveryId(state: FleetState, event: FleetEvent): string | null {
  if (event.type !== "delivery_update") {
    return null;
  }
  return state.deliveries[event.data.id] ? null : event.data.id;
}

// deliveries we think are active that a fresh snapshot does not list
export function staleActiveIds(state: FleetState, listed: Delivery[]): string[] {
  const listedIds = new Set(listed.map((d) => d.id));
  return Object.values(state.deliveries)
    .filter((d) => d.status !== "delivered" && !listedIds.has(d.id))
    .map((d) => d.id);
}

export function activeDeliveries(state: FleetState): Delivery[] {
  return Object.values(state.deliveries)
    .filter((d) => d.status !== "delivered")
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function deliveryForVehicle(state: FleetState, vehicleId: string): Delivery | undefined {
  return Object.values(state.deliveries).find((d) => d.vehicle_id === vehicleId && d.status !== "delivered");
}