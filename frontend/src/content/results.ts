// The numbers shown in the Results section. A number is written here only once it has been
// measured; until then it stays null and the page says "not measured yet".
export type Result = { label: string; value: string | null; note: string };

export const RESULTS: Result[] = [
  {
    label: "Road network",
    value: "2,151 intersections, 4,353 road segments",
    note: "Lower Manhattan up through Midtown, from OpenStreetMap (decision record 0001).",
  },
  { label: "Time to plan a route", value: null, note: "How long the engine takes to find the road route for one request." },
  { label: "Time to assign a car", value: null, note: "From pressing the button to a car being chosen and the delivery saved." },
  { label: "Live updates per second", value: null, note: "Car positions the server sends to each open page." },
];

export const NOT_MEASURED = "not measured yet";

export function resultText(result: Result): string {
  return result.value ?? NOT_MEASURED;
}