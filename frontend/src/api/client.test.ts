import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveDeliveries, getDelivery, getVehicles, requestDelivery } from "./client";

const fetchMock = vi.fn();

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const pickup = { lat: 40.7484, lon: -73.9857 };
const dropoff = { lat: 40.7527, lon: -73.9772 };

describe("reading", () => {
  it("getVehicles asks for /vehicles and returns the list", async () => {
    const cars = [{ id: "a", position: pickup, status: "idle" }];
    fetchMock.mockResolvedValue(reply(200, cars));
    expect(await getVehicles()).toEqual(cars);
    expect(fetchMock.mock.calls[0][0]).toBe("/vehicles");
  });

  it("getActiveDeliveries asks for /deliveries/active", async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    expect(await getActiveDeliveries()).toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe("/deliveries/active");
  });

  it("getDelivery asks for one delivery by id", async () => {
    fetchMock.mockResolvedValue(reply(200, { id: "d1" }));
    await getDelivery("d1");
    expect(fetchMock.mock.calls[0][0]).toBe("/deliveries/d1");
  });
});

describe("requesting", () => {
  it("requestDelivery posts both points as JSON", async () => {
    fetchMock.mockResolvedValue(reply(201, { id: "d1" }));
    await requestDelivery(pickup, dropoff);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/deliveries");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ pickup, dropoff });
  });
});

describe("failing", () => {
  it("an API error keeps its code and status", async () => {
    fetchMock.mockResolvedValue(
      reply(409, { detail: { code: "no_idle_vehicle", message: "no idle vehicle is available" } }),
    );
    await expect(requestDelivery(pickup, dropoff)).rejects.toMatchObject({ code: "no_idle_vehicle", status: 409 });
  });

  it("a validation error list becomes invalid_request", async () => {
    fetchMock.mockResolvedValue(reply(422, { detail: [{ msg: "bad" }] }));
    await expect(requestDelivery(pickup, dropoff)).rejects.toMatchObject({ code: "invalid_request", status: 422 });
  });

  it("a failed fetch becomes a network error", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(getVehicles()).rejects.toMatchObject({ code: "network", status: 0 });
  });

  it("a non-JSON 502 becomes a server error", async () => {
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(getVehicles()).rejects.toMatchObject({ code: "server", status: 502 });
  });
});