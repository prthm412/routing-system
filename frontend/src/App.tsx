import { BackgroundFrame } from "./components/BackgroundFrame";
import { Navbar } from "./components/Navbar";
import { SectionHeading } from "./components/SectionHeading";
import { useFleet } from "./hooks/useFleet";
import { TAGLINE } from "./site";
import { activeDeliveries } from "./state/fleetState";
import { FleetMap } from "./map/FleetMap";

// the map shows the live cars; the plain lists stay below it until the delivery panel replaces them
export default function App() {
  const { state, connection } = useFleet();
  const cars = Object.values(state.vehicles);
  const jobs = activeDeliveries(state);

  return (
    <>
      <BackgroundFrame />
      <div className="page">
        <Navbar />
        <main>
          <div className="hero">
            <h1>Conduit</h1>
            <p>{TAGLINE}</p>
          </div>
          <section>
            <SectionHeading id="demo" number="01" title="Demo" />
            <p className="status" data-status={connection.status}>
              <span className="status-dot" aria-hidden />
              {connection.status}
              {connection.reason ? ` (${connection.reason})` : ""}
            </p>
            <FleetMap vehicles={cars} />
            <p className="map-legend">
              <span>I idle</span> <span>P heading to pickup</span> <span>D heading to drop-off</span>
              <span>Dotted box: where cars can be sent</span>
            </p>
            <div className="panel">
              <h3>Cars ({cars.length})</h3>
              <ul className="plain-list">
                {cars.map((car) => (
                  <li key={car.id}>
                    {car.id.slice(0, 4)} {car.status} {car.position.lat.toFixed(5)}, {car.position.lon.toFixed(5)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="panel">
              <h3>Active deliveries ({jobs.length})</h3>
              <ul className="plain-list">
                {jobs.map((job) => (
                  <li key={job.id}>
                    {job.id.slice(0, 4)} {job.status} by car {job.vehicle_id.slice(0, 4)}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </main>
      </div>
    </>
  );
}