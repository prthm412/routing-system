import type { DeliveryStatus } from "./types/api";

// the words the page uses for a delivery's state
export function deliveryStatusText(status: DeliveryStatus): string {
  switch (status) {
    case "assigned":
      return "car heading to the pickup";
    case "picked_up":
      return "picked up, heading to the drop-off";
    case "delivered":
      return "delivered";
  }
}

// the arrival time as the visitor's clock shows it; null while the API has no estimate,
// and null for anything that is not a real time, so the page never shows "Invalid Date"
export function etaText(eta: string | null): string | null {
  if (eta === null) {
    return null;
  }
  const time = new Date(eta);
  if (Number.isNaN(time.getTime())) {
    return null;
  }
  return time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// ids are long UUIDs; four characters are enough to tell five cars apart
export function shortId(id: string): string {
  return id.slice(0, 4);
}