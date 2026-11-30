import { describe, expect, it } from "vitest";
import { formatClock } from "./useAttempt.ts";

describe("formatClock", () => {
  it("[valid] formats minutes and zero-padded seconds", () => {
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(600)).toBe("10:00");
  });

  it.each([
    [0, "0:00"],
    [9, "0:09"],
  ])("[edge] under a minute: %i → %s", (s, out) => {
    expect(formatClock(s)).toBe(out);
  });

  it("[edge] beyond an hour keeps counting minutes", () => {
    expect(formatClock(3725)).toBe("62:05");
  });
});
