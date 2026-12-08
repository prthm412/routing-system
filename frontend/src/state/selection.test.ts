import { describe, expect, it } from "vitest";
import type { Delivery } from "../types/api";
import { isHighlighted, toggleSelection } from "./selection";

function delivery(id: string, vehicleId: string): Delivery {
  return {
    id,
    status: "assigned",
    vehicle_id: vehicleId,
    pickup: { lat: 40.72, lon: -74.0 },
    dropoff: { lat: 40.74, lon: -73.98 },
    eta: null,
    legs: [],
  };
}

describe("toggleSelection", () => {
  it("selects a car when nothing is selected", () => {
    expect(toggleSelection(null, "car-1")).toBe("car-1");
  });

  it("moves the selection to another car", () => {
    expect(toggleSelection("car-1", "car-2")).toBe("car-2");
  });

  it("clears the selection when the selected car is chosen again", () => {
    expect(toggleSelection("car-1", "car-1")).toBeNull();
  });
});

describe("isHighlighted", () => {
  const job = delivery("job-1", "car-1");

  it("is true when the delivery's car is selected", () => {
    expect(isHighlighted(job, "car-1", new Set())).toBe(true);
  });

  it("is true for the visitor's own delivery even when nothing is selected", () => {
    expect(isHighlighted(job, null, new Set(["job-1"]))).toBe(true);
  });

  it("is false when another car is selected and the delivery is not the visitor's", () => {
    expect(isHighlighted(job, "car-2", new Set(["job-9"]))).toBe(false);
  });

  it("is false when nothing is selected and nothing is the visitor's", () => {
    expect(isHighlighted(job, null, new Set())).toBe(false);
  });
});