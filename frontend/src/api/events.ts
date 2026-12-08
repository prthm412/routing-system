import type { DeliveryStatus, FleetEvent, VehicleStatus } from "../types/api";

const VEHICLE_STATUSES: readonly string[] = ["idle", "to_pickup", "to_dropoff"];
const DELIVERY_STATUSES: readonly string[] = ["assigned", "picked_up", "delivered"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPoint(value: unknown): value is { lat: number; lon: number } {
  return isRecord(value) && typeof value.lat === "number" && typeof value.lon === "number";
}

function isVehicleStatus(value: unknown): value is VehicleStatus {
  return typeof value === "string" && VEHICLE_STATUSES.includes(value);
}

function isDeliveryStatus(value: unknown): value is DeliveryStatus {
  return typeof value === "string" && DELIVERY_STATUSES.includes(value);
}

// a message from /ws/fleet as an event, or null when it is not one we understand
export function parseEvent(raw: string): FleetEvent | null {
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(message)) {
    return null;
  }
  const { type, ts, data } = message;
  if (typeof ts !== "string" || !isRecord(data)) {
    return null;
  }
  switch (type) {
    case "position": {
      const { id, position, status } = data;
      if (typeof id === "string" && isPoint(position) && isVehicleStatus(status)) {
        return { type: "position", ts, data: { id, position: { lat: position.lat, lon: position.lon }, status } };
      }
      return null;
    }
    case "delivery_update": {
      const { id, vehicle_id, status } = data;
      if (typeof id === "string" && typeof vehicle_id === "string" && isDeliveryStatus(status)) {
        return { type: "delivery_update", ts, data: { id, vehicle_id, status } };
      }
      return null;
    }
    case "agent_message":
      return { type: "agent_message", ts, data };
    default:
      return null;
  }
}