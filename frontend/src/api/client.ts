import type { Delivery, Point, Vehicle } from "../types/api";
import { ApiError, toApiError } from "./errors";

// relative paths on purpose: the Vite proxy (dev) and Caddy (later) forward them to the API
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError("network", "could not reach the server", 0);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw toApiError(res.status, body);
  }
  return body as T;
}

export function getVehicles(): Promise<Vehicle[]> {
  return request<Vehicle[]>("/vehicles");
}

export function getActiveDeliveries(): Promise<Delivery[]> {
  return request<Delivery[]>("/deliveries/active");
}

export function getDelivery(id: string): Promise<Delivery> {
  return request<Delivery>(`/deliveries/${encodeURIComponent(id)}`);
}

export function requestDelivery(pickup: Point, dropoff: Point): Promise<Delivery> {
  return request<Delivery>("/deliveries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pickup, dropoff }),
  });
}