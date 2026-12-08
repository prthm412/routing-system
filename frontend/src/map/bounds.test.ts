import { describe, expect, it } from "vitest";
import { BOX_BOUNDS, EAST, NORTH, PAN_BOUNDS, SOUTH, WEST, insideBox } from "./bounds";

describe("insideBox", () => {
  it("is true for a spot in the middle of the box", () => {
    expect(insideBox({ lat: 40.73, lon: -73.99 })).toBe(true);
  });

  it("counts every edge and corner as inside, like the API", () => {
    expect(insideBox({ lat: SOUTH, lon: -73.99 })).toBe(true);
    expect(insideBox({ lat: NORTH, lon: -73.99 })).toBe(true);
    expect(insideBox({ lat: 40.73, lon: WEST })).toBe(true);
    expect(insideBox({ lat: 40.73, lon: EAST })).toBe(true);
    expect(insideBox({ lat: SOUTH, lon: WEST })).toBe(true);
    expect(insideBox({ lat: NORTH, lon: EAST })).toBe(true);
  });

  it("is false just past each side", () => {
    expect(insideBox({ lat: SOUTH - 0.0001, lon: -73.99 })).toBe(false);
    expect(insideBox({ lat: NORTH + 0.0001, lon: -73.99 })).toBe(false);
    expect(insideBox({ lat: 40.73, lon: WEST - 0.0001 })).toBe(false);
    expect(insideBox({ lat: 40.73, lon: EAST + 0.0001 })).toBe(false);
  });

  it("is false for Harlem, the spot the ADR says snaps 5 km away", () => {
    expect(insideBox({ lat: 40.81, lon: -73.95 })).toBe(false);
  });

  it("is false for a point that is not a number", () => {
    expect(insideBox({ lat: Number.NaN, lon: -73.99 })).toBe(false);
  });
});

describe("the bounds", () => {
  it("are written as [south, west] then [north, east], the order Leaflet wants", () => {
    expect(BOX_BOUNDS).toEqual([
      [SOUTH, WEST],
      [NORTH, EAST],
    ]);
  });

  it("let the visitor pan past every side of the box", () => {
    expect(PAN_BOUNDS[0][0]).toBeLessThan(SOUTH);
    expect(PAN_BOUNDS[0][1]).toBeLessThan(WEST);
    expect(PAN_BOUNDS[1][0]).toBeGreaterThan(NORTH);
    expect(PAN_BOUNDS[1][1]).toBeGreaterThan(EAST);
  });
});