import { describe, expect, it } from "vitest";
import { vadThreshold } from "../src/voice/speech";

describe("noisy-hall voice activity", () => {
  it("raises the speech bar when the room itself is loud", () => {
    expect(vadThreshold(0)).toBe(0.02);
    expect(vadThreshold(0.004)).toBeGreaterThan(0.02);
    const quiet = vadThreshold(0.004);
    const hall = vadThreshold(0.03);
    expect(hall).toBeGreaterThan(quiet);
    expect(hall).toBeLessThanOrEqual(0.09);
  });
});