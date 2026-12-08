import { deliveryStatusText, etaText, shortId } from "../text";
import type { Delivery } from "../types/api";

type Props = {
  deliveries: Delivery[];
  selectedVehicleId: string | null;
  ownIds: ReadonlySet<string>;
  onSelect: (vehicleId: string) => void;
};

// the jobs in progress; a row selects the car doing the job, and the arrival time shows only
// once the API has one
export function DeliveryList({ deliveries, selectedVehicleId, ownIds, onSelect }: Props) {
  return (
    <div className="panel">
      <h3>Active deliveries ({deliveries.length})</h3>
      {deliveries.length === 0 ? (
        <p className="empty">No active deliveries right now.</p>
      ) : (
        <ul className="select-list">
          {deliveries.map((delivery) => {
            const eta = etaText(delivery.eta);
            return (
              <li key={delivery.id}>
                <button
                  type="button"
                  className="row"
                  aria-pressed={delivery.vehicle_id === selectedVehicleId}
                  onClick={() => onSelect(delivery.vehicle_id)}
                >
                  <span className="row-text">
                    <span>
                      Delivery {shortId(delivery.id)}
                      {ownIds.has(delivery.id) ? " (yours)" : ""}
                    </span>
                    <span className="row-detail">
                      car {shortId(delivery.vehicle_id)}: {deliveryStatusText(delivery.status)}
                      {eta ? `, arrives about ${eta}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}