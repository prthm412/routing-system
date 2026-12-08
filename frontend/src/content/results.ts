// The numbers shown in the Results section. A number is written here only once it has been
// measured; until then it stays null and the page says "not measured yet".
export type Result = { label: string; value: string | null; note: string };

export const RESULTS: Result[] = [
  {
    label: "Road network",
    value: "2,151 intersections, 4,353 road segments",
    note: "Lower Manhattan up through Midtown, from OpenStreetMap (decision record 0001).",
  },
  {
    label: "Time to plan a route",
    value: "2 to 61 microseconds",
    note: "The C++ engine finding one road route (A*) on a short, a medium and a cross-map trip. Release build on a laptop, each trip repeated 200 times. The older Dijkstra method took 3 to 79 microseconds on the same trips.",
  },
  {
    label: "Time to assign a car",
    value: "about 11 milliseconds",
    note: "From sending the request to getting the answer: plan the trip, check every free car, save the delivery. Middle value of 29 requests on a laptop; the slowest took 38 milliseconds.",
  },
  {
    label: "Live updates per second",
    value: "about 5 per second",
    note: "Car positions sent to one open page: one per moving car per second. Counted 76 messages in 15 seconds with all 5 cars driving.",
  },
];

export const NOT_MEASURED = "not measured yet";

export function resultText(result: Result): string {
  return result.value ?? NOT_MEASURED;
}
