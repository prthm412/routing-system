import { describe, expect, it } from "vitest";
import { friendlyMessage, toApiError } from "./errors";

describe("toApiError", () => {
  it("reads code and message from the API's own errors", () => {
    const err = toApiError(409, { detail: { code: "no_idle_vehicle", message: "no idle vehicle is available" } });
    expect(err.code).toBe("no_idle_vehicle");
    expect(err.message).toBe("no idle vehicle is available");
    expect(err.status).toBe(409);
  });

  it("calls FastAPI's list-style validation error invalid_request", () => {
    expect(toApiError(422, { detail: [{ msg: "bad" }] }).code).toBe("invalid_request");
  });

  it("calls a 5xx without a usable body a server error", () => {
    expect(toApiError(502, null).code).toBe("server");
  });

  it("calls anything else unknown", () => {
    expect(toApiError(404, { nope: true }).code).toBe("unknown");
  });
});

describe("friendlyMessage", () => {
  it.each(["outside_map", "too_far_from_road", "same_location", "route_not_found", "no_idle_vehicle"])(
    "has its own text for %s",
    (code) => {
      expect(friendlyMessage(code)).not.toBe(friendlyMessage("something_else"));
    },
  );

  it("names the 300 m limit for a spot too far from a road", () => {
    expect(friendlyMessage("too_far_from_road")).toContain("300 m");
  });

  it("falls back for an unknown code", () => {
    expect(friendlyMessage("something_else")).toBe("Something went wrong. Please try again.");
  });
});