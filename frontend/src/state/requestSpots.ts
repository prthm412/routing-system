import type { Point } from "../types/api";

// the two spots the visitor is choosing on the map before asking for a delivery
export type Spots = { pickup: Point | null; dropoff: Point | null };

export const NO_SPOTS: Spots = { pickup: null, dropoff: null };

// The first click is the pickup, the second the drop-off. A click after that starts over with
// that spot as the new pickup, so the visitor never has to find a "clear" button to try again.
export function placeSpot(spots: Spots, point: Point): Spots {
  if (spots.pickup === null) {
    return { pickup: point, dropoff: null };
  }
  if (spots.dropoff === null) {
    return { pickup: spots.pickup, dropoff: point };
  }
  return { pickup: point, dropoff: null };
}

export function canRequest(spots: Spots, pending: boolean): boolean {
  return spots.pickup !== null && spots.dropoff !== null && !pending;
}

// the one line that tells the visitor what to do next
export function nextHint(spots: Spots): string {
  if (spots.pickup === null) {
    return "Click the map to choose the pickup spot (A).";
  }
  if (spots.dropoff === null) {
    return "Now click the drop-off spot (B).";
  }
  return "Press Request delivery, or click the map to start over.";
}