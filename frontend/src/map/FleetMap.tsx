import { MapContainer, Marker, Pane, Rectangle, TileLayer } from "react-leaflet";
import type { Vehicle } from "../types/api";
import { BOX_BOUNDS, PAN_BOUNDS } from "./bounds";
import { CAR_ICONS, STATUS_WORDS } from "./carIcon";

// OpenStreetMap's public tile server. Its rules ask for visible credit (the attribution below)
// and for the browser to send its normal Referer, so never set a no-referrer policy on this page.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// the box's color and dots come from CSS (class on its own pane) so they follow the theme;
// Leaflet cannot take a class on the line after it is drawn, and a fixed object here avoids
// restyling the line on every position update
const BOX_STYLE = { weight: 2, fill: false };

// the map, framed on the service area; everything that moves comes in as props
export function FleetMap({ vehicles }: { vehicles: Vehicle[] }) {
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
        <Pane name="service-box" className="service-box-pane">
          <Rectangle bounds={BOX_BOUNDS} pathOptions={BOX_STYLE} />
        </Pane>
        {vehicles.map((car) => (
          <Marker
            key={car.id}
            position={[car.position.lat, car.position.lon]}
            icon={CAR_ICONS[car.status]}
            title={`Car ${car.id.slice(0, 4)}: ${STATUS_WORDS[car.status]}`}
          />
        ))}
      </MapContainer>
    </div>
  );
}