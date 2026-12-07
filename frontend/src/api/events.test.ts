import { describe, expect, it } from "vitest";
import { parseEvent } from "./events";

const TS = "2026-12-07T10:00:00.123Z";

function message(body: object): string {
  return JSON.stringify({ ts: TS, ...body });
}

const position = { type: "position", data: { id: "c1", position: { lat: 40.73, lon: -73.99 }, status: "to_pickup" } };
const update = { type: "delivery_update", data: { id: "d1", vehicle_id: "c1", status: "picked_up" } };

describe("parseEvent accepts", () => {
  it("a position", () => {
    expect(parseEvent(message(position))).toEqual({ ...position, ts: TS });
  });

  it("a delivery update", () => {
    expect(parseEvent(message(update))).toEqual({ ...update, ts: TS });
  });

  it("an agent message", () => {
    const agent = { type: "agent_message", data: { text: "hi" } };
    expect(parseEvent(message(agent))).toEqual({ ...agent, ts: TS });
  });
});

describe("parseEvent rejects", () => {
  it.each([
    ["text that is not JSON", "not json"],
    ["JSON that is not an object", "[1, 2]"],
    ["an unknown type", message({ type: "teleport", data: {} })],
    ["a position without a point", message({ ...position, data: { id: "c1", status: "idle" } })],
    ["a position with an unknown status", message({ ...position, data: { ...position.data, status: "flying" } })],
    ["a delivery update with an unknown status", message({ ...update, data: { ...update.data, status: "lost" } })],
    ["a delivery update without a vehicle", message({ type: "delivery_update", data: { id: "d1", status: "assigned" } })],
    ["a message without ts", JSON.stringify(position)],
  ])("%s", (_name, raw) => {
    expect(parseEvent(raw)).toBeNull();
  });
});