import { describe, expect, it } from "vitest";
import { ApiError } from "./errors";
import { describeRequestError } from "./requestError";

describe("describeRequestError", () => {
  it("names the pickup when the API says the pickup is too far from a road", () => {
    const error = new ApiError("too_far_from_road", "pickup is 523 m from the nearest road node(limit 300 m)", 422);
    const text = describeRequestError(error);
    expect(text.startsWith("The pickup spot is more than 300 m")).toBe(true);
  });

  it("names the drop-off when the API says the drop-off is outside the map", () => {
    const error = new ApiError("outside_map", "dropoff is outside the supported map area", 422);
    expect(describeRequestError(error).startsWith("The drop-off spot is outside the map box")).toBe(true);
  });

  it("gives the plain message for errors that are not about one spot", () => {
    expect(describeRequestError(new ApiError("no_idle_vehicle", "no idle vehicle is available", 409))).toBe(
      "All cars are busy right now. Try again in a minute.",
    );
    expect(describeRequestError(new ApiError("network", "could not reach the server", 0))).toContain("Could not reach");
  });

  it("does not guess a spot when the message does not say which", () => {
    const error = new ApiError("outside_map", "something else", 422);
    expect(describeRequestError(error).startsWith("That spot")).toBe(true);
  });

  it("falls back to a general sentence for a code it does not know", () => {
    expect(describeRequestError(new ApiError("brand_new", "x", 400))).toBe("Something went wrong. Please try again.");
  });

  it("falls back to a general sentence for something that is not an API error", () => {
    expect(describeRequestError(new TypeError("boom"))).toBe("Something went wrong. Please try again.");
  });
});