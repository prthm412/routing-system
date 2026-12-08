import { useCallback, useState } from "react";
import { requestDelivery } from "./api/client";
import { BackgroundFrame } from "./components/BackgroundFrame";
import { CarList } from "./components/CarList";
import { ChatPanel } from "./components/ChatPanel";
import { DeliveryList } from "./components/DeliveryList";
import { HowItWorks } from "./components/HowItWorks";
import { Links } from "./components/Links";
import { Navbar } from "./components/Navbar";
import { RequestPanel } from "./components/RequestPanel";
import { Results } from "./components/Results";
import { SectionHeading } from "./components/SectionHeading";
import { SiteFooter } from "./components/SiteFooter";
import { useDeliveryRequest } from "./hooks/useDeliveryRequest";
import { useFleet } from "./hooks/useFleet";
import { useOwnDeliveries } from "./hooks/useOwnDeliveries";
import { FleetMap } from "./map/FleetMap";
import { TAGLINE } from "./site";
import { activeDeliveries } from "./state/fleetState";
import { toggleSelection } from "./state/selection";

// the whole page: the live demo first, then the sections the navbar links to
export default function App() {
  const { state, connection } = useFleet();
  const { ownIds, remember } = useOwnDeliveries();
  // the new delivery shows up on the map through its live "assigned" event, like any other
  const request = useDeliveryRequest({ send: requestDelivery, onCreated: (delivery) => remember(delivery.id) });
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const select = useCallback(
    (vehicleId: string) => setSelectedVehicleId((current) => toggleSelection(current, vehicleId)),
    [],
  );

  const cars = Object.values(state.vehicles).sort((a, b) => (a.id < b.id ? -1 : 1));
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
            <div className="demo-grid">
              <div className="demo-map">
                <FleetMap
                  vehicles={cars}
                  deliveries={jobs}
                  selectedVehicleId={selectedVehicleId}
                  ownIds={ownIds}
                  onSelect={select}
                  spots={request.spots}
                  onPlace={request.place}
                />
                <p className="map-legend">
                  <span>I idle</span> <span>P heading to pickup</span> <span>D heading to drop-off</span>
                  <span>A pickup spot, B drop-off spot</span>
                  <span>Dashed line: car to pickup. Solid line: pickup to drop-off.</span>
                  <span>Dotted box: where cars can be sent</span>
                </p>
                <p className="touch-hint">
                  On a touch screen, one finger moves the map and two fingers zoom it. Touch outside the map to scroll
                  the page.
                </p>
              </div>
              <div className="demo-side">
                <RequestPanel
                  spots={request.spots}
                  pending={request.pending}
                  notice={request.notice}
                  canSubmit={request.canSubmit}
                  onSubmit={request.submit}
                  onClear={request.clear}
                />
                <DeliveryList
                  deliveries={jobs}
                  selectedVehicleId={selectedVehicleId}
                  ownIds={ownIds}
                  onSelect={select}
                />
                <CarList cars={cars} selectedVehicleId={selectedVehicleId} onSelect={select} />
              </div>
            </div>
            <ChatPanel />
          </section>
          <HowItWorks />
          <Results />
          <Links />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}