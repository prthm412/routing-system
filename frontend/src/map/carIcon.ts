import L from "leaflet";
import type { VehicleStatus } from "../types/api";

// A car is a square with one letter, so the state never depends on color alone.
// The colors come from the CSS classes in styles.css, which follow the theme.
export const STATUS_LETTER: Record<VehicleStatus, string> = {
  idle: "I",
  to_pickup: "P",
  to_dropoff: "D",
};

export const STATUS_WORDS: Record<VehicleStatus, string> = {
  idle: "idle",
  to_pickup: "heading to pickup",
  to_dropoff: "heading to drop-off",
};

const SIZE = 22;

function makeIcon(status: VehicleStatus): L.DivIcon {
  return L.divIcon({
    className: `car-marker car-marker-${status}`,
    html: STATUS_LETTER[status],
    iconSize: [SIZE, SIZE],
    iconAnchor: [SIZE / 2, SIZE / 2],
  });
}

// built once: Leaflet icons can be shared by every marker with the same look
export const CAR_ICONS: Record<VehicleStatus, L.DivIcon> = {
  idle: makeIcon("idle"),
  to_pickup: makeIcon("to_pickup"),
  to_dropoff: makeIcon("to_dropoff"),
};