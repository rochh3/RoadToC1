import { describe, expect, it } from "vitest";
import type { ExerciseContent } from "@roadtoc1/shared";
import { isReading } from "./Reading.tsx";

const c = (part: string) => ({ part }) as unknown as ExerciseContent;

describe("isReading", () => {
  it.each(["reading-5", "reading-6", "reading-7", "reading-8"])("true para %s", (p) => {
    expect(isReading(c(p))).toBe(true);
  });

  it.each(["uoe-1", "uoe-2", "uoe-3", "uoe-4"])("false para %s", (p) => {
    expect(isReading(c(p))).toBe(false);
  });

  it.each(["", "Reading-5", "xreading-5", "listening-1"])("false para part %j", (p) => {
    expect(isReading(c(p))).toBe(false);
  });
});
