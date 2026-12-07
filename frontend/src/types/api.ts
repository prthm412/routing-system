// the shapes the API returns (service/app/schemas); paths are [lat, lon] like Leaflet wants
export type Point = { lat: number; lon: number };

export type VehicleStatus = "idle" | "to_pickup" | "to_dropoff";
export type DeliveryStatus = "assigned" | "picked_up" | "delivered";

export type Vehicle = { id: string; position: Point; status: VehicleStatus };

export type Leg = {
  leg: "to_pickup" | "to_dropoff";
  distance_m: number;
  duration_sec: number | null;
  path: [number, number][];
};

export type Delivery = {
  id: string;
  status: DeliveryStatus;
  vehicle_id: string;
  pickup: Point;
  dropoff: Point;
  eta: string | null;
  legs: Leg[]; // to_pickup first
};

// messages on /ws/fleet (service/app/schemas/events.py); a position carries exactly a Vehicle
export type PositionEvent = { type: "position"; data: Vehicle; ts: string };
export type DeliveryUpdateEvent = {
  type: "delivery_update";
  data: { id: string; vehicle_id: string; status: DeliveryStatus };
  ts: string;
};
export type AgentMessageEvent = { type: "agent_message"; data: Record<string, unknown>; ts: string };
export type FleetEvent = PositionEvent | DeliveryUpdateEvent | AgentMessageEvent;