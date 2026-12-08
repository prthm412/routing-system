import type { Point } from "../types/api";

// The service area from docs/adr/0001-nyc-single-city-bounded-graph.md.
// These four numbers are the same ones as MAP_WEST, MAP_SOUTH, MAP_EAST and MAP_NORTH in
// service/app/core/planning.py: change them in both places or the page and the API will disagree.
export const WEST = -74.02;
export const SOUTH = 40.7;
export const EAST = -73.965;
export const NORTH = 40.765;

// Leaflet writes a rectangle as [[south, west], [north, east]]
export const BOX_BOUNDS: [[number, number], [number, number]] = [
  [SOUTH, WEST],
  [NORTH, EAST],
];

// how far past the box the visitor may pan, in degrees: enough to click a spot outside the box
// and get the friendly message, not enough to wander off to another city
const PAN_MARGIN = 0.01;

export const PAN_BOUNDS: [[number, number], [number, number]] = [
  [SOUTH - PAN_MARGIN, WEST - PAN_MARGIN],
  [NORTH + PAN_MARGIN, EAST + PAN_MARGIN],
];

// the same test as the API: the edges count as inside
export function insideBox(point: Point): boolean {
  return point.lat >= SOUTH && point.lat <= NORTH && point.lon >= WEST && point.lon <= EAST;
}