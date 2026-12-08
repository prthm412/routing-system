import type { Delivery } from "../types/api";

// The page selects by car: clicking a car, a car row or a delivery row all mean "this car".
// Clicking the car that is already selected clears the selection.
export function toggleSelection(current: string | null, vehicleId: string): string | null {
  return current === vehicleId ? null : vehicleId;
}

// a delivery is drawn thick when its car is selected or when it is one this visitor asked for
export function isHighlighted(
  delivery: Delivery,
  selectedVehicleId: string | null,
  ownIds: ReadonlySet<string>,
): boolean {
  return delivery.vehicle_id === selectedVehicleId || ownIds.has(delivery.id);
}