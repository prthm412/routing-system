// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readOwnIds, rememberOwnId } from "./ownDeliveries";

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("readOwnIds", () => {
  it("is empty when nothing was remembered", () => {
    expect(readOwnIds().size).toBe(0);
  });

  it("is empty when the stored text is not JSON", () => {
    window.sessionStorage.setItem("conduit-own-deliveries", "not json");
    expect(readOwnIds().size).toBe(0);
  });

  it("is empty when the stored value is not a list", () => {
    window.sessionStorage.setItem("conduit-own-deliveries", '{"a":1}');
    expect(readOwnIds().size).toBe(0);
  });

  it("keeps only the text entries of a mixed list", () => {
    window.sessionStorage.setItem("conduit-own-deliveries", '["a", 3, null, "b"]');
    expect([...readOwnIds()]).toEqual(["a", "b"]);
  });

  it("is empty when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readOwnIds().size).toBe(0);
  });
});

describe("rememberOwnId", () => {
  it("remembers an id and reads it back later", () => {
    rememberOwnId("job-1");
    expect([...readOwnIds()]).toEqual(["job-1"]);
  });

  it("keeps earlier ids and counts a repeated id once", () => {
    rememberOwnId("job-1");
    rememberOwnId("job-2");
    rememberOwnId("job-1");
    expect([...readOwnIds()].sort()).toEqual(["job-1", "job-2"]);
  });

  it("keeps only the newest 20", () => {
    for (let i = 1; i <= 25; i += 1) {
      rememberOwnId(`job-${i}`);
    }
    const ids = readOwnIds();
    expect(ids.size).toBe(20);
    expect(ids.has("job-25")).toBe(true);
    expect(ids.has("job-6")).toBe(true);
    expect(ids.has("job-5")).toBe(false);
  });

  it("still returns the id when storage throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(rememberOwnId("job-1").has("job-1")).toBe(true);
  });
});