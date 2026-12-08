// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Vehicle } from "../types/api";
import { useFleet } from "./useFleet";

class FakeSocket {
  url: string;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: unknown }) => void) | null = null;
  onclose: ((close: { code: number; reason: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    sockets.push(this);
  }

  close(): void {
    this.closed = true;
  }

  open(): void {
    this.onopen?.();
  }

  receive(body: object): void {
    this.onmessage?.({ data: JSON.stringify(body) });
  }
}

const car: Vehicle = { id: "c1", position: { lat: 40.73, lon: -73.99 }, status: "idle" };

const fetchMock = vi.fn();
let sockets: FakeSocket[];

function reply(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  sockets = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation((path: string) => Promise.resolve(reply(path === "/vehicles" ? [car] : [])));
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useFleet", () => {
  it("connects to the page's own address, then shows the snapshot and goes live", async () => {
    const { result } = renderHook(() => useFleet());
    expect(result.current.connection.status).toBe("connecting");
    expect(sockets[0].url).toBe("ws://localhost:3000/ws/fleet");
    act(() => sockets[0].open());
    await waitFor(() => expect(result.current.connection.status).toBe("live"));
    expect(Object.keys(result.current.state.vehicles)).toEqual(["c1"]);
  });

  it("shows a position that arrives over the socket", async () => {
    const { result } = renderHook(() => useFleet());
    act(() => sockets[0].open());
    await waitFor(() => expect(result.current.connection.status).toBe("live"));
    act(() =>
      sockets[0].receive({
        type: "position",
        data: { id: "c1", position: { lat: 40.74, lon: -73.98 }, status: "to_pickup" },
        ts: "2026-12-07T10:00:00.123Z",
      }),
    );
    expect(result.current.state.vehicles["c1"].position).toEqual({ lat: 40.74, lon: -73.98 });
  });

  it("keeps one live connection through React's double mount in development", async () => {
    const { result } = renderHook(() => useFleet(), { wrapper: StrictMode });
    expect(sockets).toHaveLength(2);
    expect(sockets[0].closed).toBe(true);
    expect(sockets[1].closed).toBe(false);
    act(() => sockets[0].open()); // the first connection is dead, so this must do nothing
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => sockets[1].open());
    await waitFor(() => expect(result.current.connection.status).toBe("live"));
    expect(fetchMock).toHaveBeenCalledTimes(2); // the cars and the active deliveries, once
  });

  it("closes the socket when the component goes away", () => {
    const { unmount } = renderHook(() => useFleet());
    unmount();
    expect(sockets[0].closed).toBe(true);
  });
});