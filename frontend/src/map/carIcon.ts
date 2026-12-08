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

function makeIcon(className: string, letter: string): L.DivIcon {
  return L.divIcon({
    className,
    html: letter,
    iconSize: [SIZE, SIZE],
    iconAnchor: [SIZE / 2, SIZE / 2],
  });
}

function carIcons(selected: boolean): Record<VehicleStatus, L.DivIcon> {
  const extra = selected ? " car-marker-selected" : "";
  return {
    idle: makeIcon(`car-marker car-marker-idle${extra}`, STATUS_LETTER.idle),
    to_pickup: makeIcon(`car-marker car-marker-to_pickup${extra}`, STATUS_LETTER.to_pickup),
    to_dropoff: makeIcon(`car-marker car-marker-to_dropoff${extra}`, STATUS_LETTER.to_dropoff),
  };
}

// built once: Leaflet icons can be shared by every marker with the same look
export const CAR_ICONS = carIcons(false);
export const SELECTED_CAR_ICONS = carIcons(true);

// the two spots of a highlighted delivery: A is where the package is picked up, B where it goes
export const STOP_ICONS = {
  pickup: makeIcon("stop-marker", "A"),
  dropoff: makeIcon("stop-marker", "B"),
};

// the two spots the visitor is choosing: same letters as a delivery's stops, a solid copper outline
export const SPOT_ICONS = {
  pickup: makeIcon("stop-marker stop-marker-spot", "A"),
  dropoff: makeIcon("stop-marker stop-marker-spot", "B"),
};