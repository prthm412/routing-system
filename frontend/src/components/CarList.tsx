import { STATUS_LETTER, STATUS_WORDS } from "../map/carIcon";
import { shortId } from "../text";
import type { Vehicle } from "../types/api";

type Props = {
  cars: Vehicle[];
  selectedVehicleId: string | null;
  onSelect: (vehicleId: string) => void;
};

// the same cars as the map, as rows: a keyboard-friendly way to select one
export function CarList({ cars, selectedVehicleId, onSelect }: Props) {
  return (
    <div className="panel">
      <h3>Cars ({cars.length})</h3>
      <ul className="select-list">
        {cars.map((car) => (
          <li key={car.id}>
            <button
              type="button"
              className="row"
              aria-pressed={car.id === selectedVehicleId}
              onClick={() => onSelect(car.id)}
            >
              <span className={`car-marker car-marker-${car.status} row-letter`} aria-hidden>
                {STATUS_LETTER[car.status]}
              </span>
              <span className="row-text">
                <span>Car {shortId(car.id)}</span>
                <span className="row-detail">{STATUS_WORDS[car.status]}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}