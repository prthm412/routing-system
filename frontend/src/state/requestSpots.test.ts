import { describe, expect, it } from "vitest";
import { NO_SPOTS, canRequest, nextHint, placeSpot } from "./requestSpots";

const a = { lat: 40.72, lon: -74.0 };
const b = { lat: 40.74, lon: -73.98 };
const c = { lat: 40.75, lon: -73.97 };

describe("placeSpot", () => {
  it("makes the first click the pickup", () => {
    expect(placeSpot(NO_SPOTS, a)).toEqual({ pickup: a, dropoff: null });
  });

  it("makes the second click the drop-off and keeps the pickup", () => {
    expect(placeSpot({ pickup: a, dropoff: null }, b)).toEqual({ pickup: a, dropoff: b });
  });

  it("starts over on a third click, with that spot as the new pickup", () => {
    expect(placeSpot({ pickup: a, dropoff: b }, c)).toEqual({ pickup: c, dropoff: null });
  });
});

describe("canRequest", () => {
  it("needs both spots", () => {
    expect(canRequest(NO_SPOTS, false)).toBe(false);
    expect(canRequest({ pickup: a, dropoff: null }, false)).toBe(false);
    expect(canRequest({ pickup: a, dropoff: b }, false)).toBe(true);
  });

  it("is false while a request is pending", () => {
    expect(canRequest({ pickup: a, dropoff: b }, true)).toBe(false);
  });
});

describe("nextHint", () => {
  it("tells the visitor what to do at each stage", () => {
    expect(nextHint(NO_SPOTS)).toContain("pickup");
    expect(nextHint({ pickup: a, dropoff: null })).toContain("drop-off");
    expect(nextHint({ pickup: a, dropoff: b })).toContain("Request delivery");
  });
});