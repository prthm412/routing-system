import { describe, expect, it } from "vitest";
import { NOT_MEASURED, RESULTS, resultText } from "./results";

describe("resultText", () => {
  it("shows the value once it has been measured", () => {
    expect(resultText({ label: "x", value: "12 ms", note: "" })).toBe("12 ms");
  });

  it("says not measured yet while there is no value", () => {
    expect(resultText({ label: "x", value: null, note: "" })).toBe(NOT_MEASURED);
  });
});

describe("RESULTS", () => {
  it("never shows an empty or placeholder number as if it were a measurement", () => {
    for (const result of RESULTS) {
      expect(result.value === null || result.value.trim().length > 0).toBe(true);
    }
  });
});