import {
  applyDeliveries,
  applyEvent,
  applySnapshot,
  dropDelivery,
  emptyFleet,
  staleActiveIds,
  unknownDeliveryId,
} from "../state/fleetState";
import type { FleetState } from "../state/fleetState";
import type { Delivery, FleetEvent, Vehicle } from "../types/api";
import { ApiError } from "./errors";
import { parseEvent } from "./events";

export const BACKOFF_START_MS = 1_000;
export const BACKOFF_MAX_MS = 30_000;
export const REFRESH_MS = 30_000;
// a connection that stayed up this long counts as healthy, so the next wait starts small again
export const STABLE_MS = 10_000;

export type Connection = {
  status: "connecting" | "live" | "reconnecting";
  reason: string | null; // why the last connection ended: the server's close reason or a plain description
};

export type FleetApi = {
  getVehicles: () => Promise<Vehicle[]>;
  getActiveDeliveries: () => Promise<Delivery[]>;
  getDelivery: (id: string) => Promise<Delivery>;
};

export type FleetConnectionOptions = {
  url: string;
  openSocket: (url: string) => WebSocket;
  api: FleetApi;
  onState: (state: FleetState) => void;
  onConnection: (connection: Connection) => void;
  // calls back when the tab becomes visible again; returns a function that stops listening
  onVisible: (callback: () => void) => () => void;
};

// the page's own address, so it is wss behind HTTPS and the same host the proxy (or Caddy) serves
export function fleetSocketUrl(where: { protocol: string; host: string }): string {
  const scheme = where.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${where.host}/ws/fleet`;
}

export function nextBackoff(current: number): number {
  return Math.min(current * 2, BACKOFF_MAX_MS);
}

// a browser reports a socket that dropped without a goodbye with an empty reason
export function describeClose(reason: string): string {
  return reason.trim() === "" ? "connection lost" : reason;
}

// opens the socket, keeps what arrives, loads the snapshot, applies what was kept, then stays live.
// returns a function that stops everything
export function startFleetConnection(options: FleetConnectionOptions): () => void {
  const { url, openSocket, api, onState, onConnection, onVisible } = options;

  let state: FleetState = emptyFleet;
  let stopped = false;
  let generation = 0; // one number per attempt, so an answer that comes late from a dead connection is ignored
  let socket: WebSocket | null = null;
  let live = false; // true once the first snapshot is in; from then on events apply at once
  let liveSince = 0;
  let buffer: FleetEvent[] | null = null; // events kept while a snapshot is on its way
  let refreshing = false;
  let backoff = BACKOFF_START_MS;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  const asked = new Set<string>(); // deliveries being fetched right now, so none is asked for twice

  function setState(next: FleetState): void {
    if (next !== state) {
      state = next;
      onState(state);
    }
  }

  async function fetchDelivery(id: string): Promise<void> {
    if (asked.has(id)) {
      return;
    }
    asked.add(id);
    try {
      const delivery = await api.getDelivery(id);
      if (!stopped) {
        setState(applyDeliveries(state, [delivery]));
      }
    } catch (error) {
      // 404: the API does not know it (for example after a dev reset), so forget it.
      // any other failure keeps what we have, and the next refresh asks again
      if (!stopped && error instanceof ApiError && error.status === 404) {
        setState(dropDelivery(state, id));
      }
    } finally {
      asked.delete(id);
    }
  }

  function handleEvent(event: FleetEvent): void {
    buffer?.push(event); // kept for after the snapshot, which may be older than this event
    if (!live) {
      return; // before the first snapshot the buffer is all there is
    }
    const missing = unknownDeliveryId(state, event);
    setState(applyEvent(state, event));
    if (missing) {
      void fetchDelivery(missing);
    }
  }

  async function loadSnapshot(mine: number): Promise<void> {
    try {
      const [vehicles, deliveries] = await Promise.all([api.getVehicles(), api.getActiveDeliveries()]);
      if (mine !== generation) {
        return; // this connection died while we were waiting
      }
      let next = applySnapshot(state, { vehicles, deliveries });
      const kept = buffer ?? [];
      buffer = null;
      for (const event of kept) {
        next = applyEvent(next, event);
      }
      const unknown = kept.map((event) => unknownDeliveryId(next, event)).filter((id): id is string => id !== null);
      const stale = staleActiveIds(next, deliveries);
      setState(next);
      for (const id of new Set([...unknown, ...stale])) {
        void fetchDelivery(id);
      }
      if (!live) {
        live = true;
        liveSince = Date.now();
        onConnection({ status: "live", reason: null });
        refreshTimer = setInterval(refresh, REFRESH_MS);
      }
    } catch (error) {
      if (mine !== generation) {
        return;
      }
      buffer = null;
      if (!live) {
        lost(error instanceof ApiError ? error.message : "could not load the fleet");
      }
      // a failed refresh changes nothing: the socket is still delivering and the next refresh tries again
    }
  }

  // events keep applying while the snapshot is on its way, and are kept to be replayed on top of it
  function refresh(): void {
    if (stopped || !live || refreshing) {
      return;
    }
    refreshing = true;
    buffer = [];
    void loadSnapshot(generation).finally(() => {
      refreshing = false;
    });
  }

  function lost(reason: string): void {
    generation += 1;
    live = false;
    buffer = null;
    refreshing = false;
    clearInterval(refreshTimer);
    if (liveSince > 0 && Date.now() - liveSince >= STABLE_MS) {
      backoff = BACKOFF_START_MS;
    }
    liveSince = 0;
    socket?.close(); // does nothing when it is already closed
    socket = null;
    onConnection({ status: "reconnecting", reason });
    retryTimer = setTimeout(connect, backoff);
    backoff = nextBackoff(backoff);
  }

  function connect(): void {
    if (stopped) {
      return;
    }
    generation += 1;
    const mine = generation;
    buffer = [];
    let ws: WebSocket;
    try {
      ws = openSocket(url);
    } catch {
      lost("could not open the connection");
      return;
    }
    socket = ws;
    ws.onopen = () => {
      if (mine === generation) {
        void loadSnapshot(mine);
      }
    };
    ws.onmessage = (message) => {
      if (mine !== generation || typeof message.data !== "string") {
        return;
      }
      const event = parseEvent(message.data);
      if (event) {
        handleEvent(event);
      }
    };
    ws.onclose = (close) => {
      if (mine === generation) {
        lost(describeClose(close.reason));
      }
    };
  }

  const unsubscribe = onVisible(refresh);
  onConnection({ status: "connecting", reason: null });
  connect();

  return function stop(): void {
    stopped = true;
    generation += 1;
    clearTimeout(retryTimer);
    clearInterval(refreshTimer);
    unsubscribe();
    socket?.close();
    socket = null;
  };
}