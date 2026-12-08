import { useMemo } from "react";
import { MapContainer, Marker, Pane, Polyline, Rectangle, TileLayer, useMapEvents } from "react-leaflet";
import type { Spots } from "../state/requestSpots";
import { isHighlighted } from "../state/selection";
import { shortId } from "../text";
import type { Delivery, Point, Vehicle } from "../types/api";
import { BOX_BOUNDS, PAN_BOUNDS } from "./bounds";
import { CAR_ICONS, SELECTED_CAR_ICONS, SPOT_ICONS, STATUS_WORDS, STOP_ICONS } from "./carIcon";

// OpenStreetMap's public tile server. Its rules ask for visible credit (the attribution below)
// and for the browser to send its normal Referer, so never set a no-referrer policy on this page.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Colors and the box's dots come from CSS on each pane, so they follow the theme; Leaflet cannot
// take a class on a line after it is drawn. The line styles are fixed objects so a line is not
// restyled on every position update. The car's way to the pickup is dashed, the way on to the
// drop-off is solid, so the two legs differ by shape and not only by place.
const BOX_STYLE = { weight: 2, fill: false };
const THIN_TO_PICKUP = { weight: 2, dashArray: "4 6" };
const THIN_TO_DROPOFF = { weight: 2 };
const THICK_TO_PICKUP = { weight: 5, dashArray: "8 8" };
const THICK_TO_DROPOFF = { weight: 5 };

type Props = {
  vehicles: Vehicle[];
  deliveries: Delivery[];
  selectedVehicleId: string | null;
  ownIds: ReadonlySet<string>;
  onSelect: (vehicleId: string) => void;
  spots: Spots;
  onPlace: (point: Point) => void;
};

// a click on the bare map chooses a spot; cars and the stop squares do not pass their clicks on
function ClickCatcher({ onPlace }: { onPlace: (point: Point) => void }) {
  useMapEvents({
    click: (event) => onPlace({ lat: event.latlng.lat, lon: event.latlng.lng }),
  });
  return null;
}

function CarMarker({
  car,
  selected,
  onSelect,
}: {
  car: Vehicle;
  selected: boolean;
  onSelect: (vehicleId: string) => void;
}) {
  const handlers = useMemo(() => ({ click: () => onSelect(car.id) }), [car.id, onSelect]);
  return (
    <Marker
      position={[car.position.lat, car.position.lon]}
      icon={(selected ? SELECTED_CAR_ICONS : CAR_ICONS)[car.status]}
      zIndexOffset={selected ? 1000 : 0}
      title={`Car ${shortId(car.id)}: ${STATUS_WORDS[car.status]}`}
      eventHandlers={handlers}
    />
  );
}

function Routes({ deliveries, thick }: { deliveries: Delivery[]; thick: boolean }) {
  return (
    <>
      {deliveries.flatMap((delivery) =>
        delivery.legs.map((leg) => {
          const toPickup = leg.leg === "to_pickup";
          const style = thick
            ? toPickup
              ? THICK_TO_PICKUP
              : THICK_TO_DROPOFF
            : toPickup
              ? THIN_TO_PICKUP
              : THIN_TO_DROPOFF;
          return <Polyline key={`${delivery.id}-${leg.leg}`} positions={leg.path} pathOptions={style} />;
        }),
      )}
    </>
  );
}

// the map, framed on the service area; everything that moves comes in as props
export function FleetMap({ vehicles, deliveries, selectedVehicleId, ownIds, onSelect, spots, onPlace }: Props) {
  const highlighted = deliveries.filter((d) => isHighlighted(d, selectedVehicleId, ownIds));
  const others = deliveries.filter((d) => !isHighlighted(d, selectedVehicleId, ownIds));

  return (
    <div className="map-wrap">
      <MapContainer
        bounds={BOX_BOUNDS}
        boundsOptions={{ padding: [16, 16] }}
        maxBounds={PAN_BOUNDS}
        maxBoundsViscosity={1}
        minZoom={12}
        maxZoom={18}
        scrollWheelZoom={false}
        className="map"
      >
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
        <ClickCatcher onPlace={onPlace} />
        <Pane name="service-box" className="service-box-pane">
          <Rectangle bounds={BOX_BOUNDS} pathOptions={BOX_STYLE} />
        </Pane>
        <Pane name="routes" className="route-pane">
          <Routes deliveries={others} thick={false} />
        </Pane>
        <Pane name="routes-highlighted" className="route-highlight-pane">
          <Routes deliveries={highlighted} thick />
        </Pane>
        {highlighted.map((delivery) => (
          <Marker
            key={`${delivery.id}-pickup`}
            position={[delivery.pickup.lat, delivery.pickup.lon]}
            icon={STOP_ICONS.pickup}
            title={`Delivery ${shortId(delivery.id)}: pickup`}
            zIndexOffset={500}
            keyboard={false}
            interactive={false}
          />
        ))}
        {highlighted.map((delivery) => (
          <Marker
            key={`${delivery.id}-dropoff`}
            position={[delivery.dropoff.lat, delivery.dropoff.lon]}
            icon={STOP_ICONS.dropoff}
            title={`Delivery ${shortId(delivery.id)}: drop-off`}
            zIndexOffset={500}
            keyboard={false}
            interactive={false}
          />
        ))}
        {spots.pickup && (
          <Marker
            position={[spots.pickup.lat, spots.pickup.lon]}
            icon={SPOT_ICONS.pickup}
            zIndexOffset={700}
            keyboard={false}
            interactive={false}
          />
        )}
        {spots.dropoff && (
          <Marker
            position={[spots.dropoff.lat, spots.dropoff.lon]}
            icon={SPOT_ICONS.dropoff}
            zIndexOffset={700}
            keyboard={false}
            interactive={false}
          />
        )}
        {vehicles.map((car) => (
          <CarMarker key={car.id} car={car} selected={car.id === selectedVehicleId} onSelect={onSelect} />
        ))}
      </MapContainer>
    </div>
  );
}