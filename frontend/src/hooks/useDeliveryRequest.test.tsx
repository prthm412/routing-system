// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/errors";
import type { Delivery, Point } from "../types/api";
import { useDeliveryRequest } from "./useDeliveryRequest";

const inside1: Point = { lat: 40.72, lon: -74.0 };
const inside2: Point = { lat: 40.74, lon: -73.98 };
const outside: Point = { lat: 40.81, lon: -73.95 };

function delivery(): Delivery {
  return {
    id: "job-1",
    status: "assigned",
    vehicle_id: "abcd1234",
    pickup: inside1,
    dropoff: inside2,
    eta: null,
    legs: [],
  };
}

afterEach(() => {
  cleanup();
});

function setup(send = vi.fn().mockResolvedValue(delivery())) {
  const onCreated = vi.fn();
  const view = renderHook(() => useDeliveryRequest({ send, onCreated }));
  return { ...view, send, onCreated };
}

function chooseBoth(result: { current: ReturnType<typeof useDeliveryRequest> }) {
  act(() => result.current.place(inside1));
  act(() => result.current.place(inside2));
}

describe("useDeliveryRequest: choosing spots", () => {
  it("refuses a spot outside the box with a message and keeps what was chosen", () => {
    const { result } = setup();
    act(() => result.current.place(inside1));
    act(() => result.current.place(outside));
    expect(result.current.spots).toEqual({ pickup: inside1, dropoff: null });
    expect(result.current.notice?.kind).toBe("error");
    expect(result.current.notice?.text).toContain("dotted box");
  });

  it("cannot submit until both spots are chosen", async () => {
    const { result, send } = setup();
    act(() => result.current.place(inside1));
    expect(result.current.canSubmit).toBe(false);
    await act(async () => result.current.submit());
    expect(send).not.toHaveBeenCalled();
  });

  it("clears the spots and the message", () => {
    const { result } = setup();
    act(() => result.current.place(inside1));
    act(() => result.current.place(outside));
    act(() => result.current.clear());
    expect(result.current.spots).toEqual({ pickup: null, dropoff: null });
    expect(result.current.notice).toBeNull();
  });
});

describe("useDeliveryRequest: sending", () => {
  it("sends both spots, tells the page about the new delivery and clears the spots", async () => {
    const { result, send, onCreated } = setup();
    chooseBoth(result);
    expect(result.current.canSubmit).toBe(true);
    await act(async () => result.current.submit());
    expect(send).toHaveBeenCalledWith(inside1, inside2);
    expect(onCreated).toHaveBeenCalledWith(delivery());
    expect(result.current.spots).toEqual({ pickup: null, dropoff: null });
    expect(result.current.notice?.kind).toBe("success");
    expect(result.current.notice?.text).toContain("abcd");
    expect(result.current.pending).toBe(false);
  });

  it("keeps both spots after an error and says which spot is the problem", async () => {
    const send = vi
      .fn()
      .mockRejectedValue(new ApiError("too_far_from_road", "dropoff is 523 m from the nearest road node(limit 300 m)", 422));
    const { result, onCreated } = setup(send);
    chooseBoth(result);
    await act(async () => result.current.submit());
    expect(result.current.spots).toEqual({ pickup: inside1, dropoff: inside2 });
    expect(result.current.notice?.kind).toBe("error");
    expect(result.current.notice?.text.startsWith("The drop-off spot")).toBe(true);
    expect(onCreated).not.toHaveBeenCalled();
    expect(result.current.pending).toBe(false);
    expect(result.current.canSubmit).toBe(true);
  });

  it("sends once while a request is pending and ignores clicks on the map meanwhile", async () => {
    let finish: (value: Delivery) => void = () => {};
    const send = vi.fn().mockReturnValue(
      new Promise<Delivery>((resolve) => {
        finish = resolve;
      }),
    );
    const { result } = setup(send);
    chooseBoth(result);
    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = result.current.submit();
    });
    expect(result.current.pending).toBe(true);
    expect(result.current.canSubmit).toBe(false);
    await act(async () => result.current.submit());
    act(() => result.current.place(inside1));
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.spots).toEqual({ pickup: inside1, dropoff: inside2 });
    await act(async () => {
      finish(delivery());
      await first;
    });
    expect(result.current.pending).toBe(false);
  });
});