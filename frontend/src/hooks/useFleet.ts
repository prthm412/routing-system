import { useEffect, useState } from "react";
import { watchTabVisible } from "../api/browser";
import { getActiveDeliveries, getDelivery, getVehicles } from "../api/client";
import { fleetSocketUrl, startFleetConnection } from "../api/fleetSocket";
import type { Connection } from "../api/fleetSocket";
import { emptyFleet } from "../state/fleetState";
import type { FleetState } from "../state/fleetState";

// the live fleet for a component: the cars and deliveries, and how the connection is doing
export function useFleet(): { state: FleetState; connection: Connection } {
  const [state, setState] = useState<FleetState>(emptyFleet);
  const [connection, setConnection] = useState<Connection>({ status: "connecting", reason: null });

  useEffect(() => {
    // the returned stop function runs when the component goes away (and between React's two dev mounts)
    return startFleetConnection({
      url: fleetSocketUrl(window.location),
      openSocket: (url) => new WebSocket(url),
      api: { getVehicles, getActiveDeliveries, getDelivery },
      onState: setState,
      onConnection: setConnection,
      onVisible: watchTabVisible,
    });
  }, []);

  return { state, connection };
}