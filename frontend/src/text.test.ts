import { describe, expect, it } from "vitest";
import { deliveryStatusText, etaText, shortId } from "./text";

describe("deliveryStatusText", () => {
  it("says where the car is for each state", () => {
    expect(deliveryStatusText("assigned")).toBe("car heading to the pickup");
    expect(deliveryStatusText("picked_up")).toBe("picked up, heading to the drop-off");
    expect(deliveryStatusText("delivered")).toBe("delivered");
  });
});

describe("etaText", () => {
  it("is null while the API has no estimate", () => {
    expect(etaText(null)).toBeNull();
  });

  it("is null for text that is not a time, never 'Invalid Date'", () => {
    expect(etaText("soon")).toBeNull();
    expect(etaText("")).toBeNull();
  });

  it("is a clock time for a real timestamp", () => {
    const text = etaText("2026-12-08T10:30:00Z");
    expect(text).not.toBeNull();
    expect(text).toMatch(/\d/);
  });
});

describe("shortId", () => {
  it("keeps the first four characters", () => {
    expect(shortId("abcd1234-0000")).toBe("abcd");
  });
});