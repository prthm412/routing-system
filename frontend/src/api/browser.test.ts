// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchTabVisible } from "./browser";

function showTab(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  Reflect.deleteProperty(document, "visibilityState");
});

describe("watchTabVisible", () => {
  it("calls back when the tab becomes visible", () => {
    const callback = vi.fn();
    const stop = watchTabVisible(callback);
    showTab("visible");
    expect(callback).toHaveBeenCalledTimes(1);
    stop();
  });

  it("does not call back when the tab is hidden", () => {
    const callback = vi.fn();
    const stop = watchTabVisible(callback);
    showTab("hidden");
    expect(callback).not.toHaveBeenCalled();
    stop();
  });

  it("stops calling back once stopped", () => {
    const callback = vi.fn();
    const stop = watchTabVisible(callback);
    stop();
    showTab("visible");
    expect(callback).not.toHaveBeenCalled();
  });
});