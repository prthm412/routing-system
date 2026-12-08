import { useFleet } from "./hooks/useFleet";
import { activeDeliveries } from "./state/fleetState";

// a plain view of the live data, until the map and the real page replace it
export default function App() {
  const { state, connection } = useFleet();
  const cars = Object.values(state.vehicles);
  const jobs = activeDeliveries(state);

  return (
    <main>
      <p>
        Connection: {connection.status}
        {connection.reason ? ` (${connection.reason})` : ""}
      </p>
      <h2>Cars ({cars.length})</h2>
      <ul>
        {cars.map((car) => (
          <li key={car.id}>
            {car.id.slice(0, 4)} {car.status} {car.position.lat.toFixed(5)}, {car.position.lon.toFixed(5)}
          </li>
        ))}
      </ul>
      <h2>Active deliveries ({jobs.length})</h2>
      <ul>
        {jobs.map((job) => (
          <li key={job.id}>
            {job.id.slice(0, 4)} {job.status} by car {job.vehicle_id.slice(0, 4)}
          </li>
        ))}
      </ul>
    </main>
  );
}