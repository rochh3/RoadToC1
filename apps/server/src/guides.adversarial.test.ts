import { describe, expect, it } from "vitest";
import { schemaGuide } from "./guides.ts";

const PARTS_OK = ["uoe-1", "uoe-2", "uoe-3", "uoe-4", "reading-5", "reading-6", "reading-7", "reading-8"];

describe("schemaGuide adversarial", () => {
  it.each(["__proto__", "constructor", "toString", "hasOwnProperty", "uoe-9", ""])(
    "abuse: part desconocido %j devuelve el aviso Unknown sin lanzar",
    (part) => {
      // Act
      const out = schemaGuide(part);

      // Assert
      expect(out.startsWith("Unknown or unsupported part")).toBe(true);
      expect(out).not.toContain("JSON Schema");
    },
  );

  it.each([
    ["crlf", "uoe-1\r\nX-Injected: 1"],
    ["script", "<script>alert(1)</script>"],
    ["nul", "uoe-1\x00"],
    ["huge", "a".repeat(100_000)],
  ])("seguridad: part malicioso (%s) no vuelca esquemas y responde acotado", (_id, part) => {
    // Act
    const out = schemaGuide(part);

    // Assert
    expect(out).toContain("Unknown or unsupported part");
    expect(out).not.toContain("JSON Schema");
    expect(out.length).toBeLessThan(100_000 + 500);
  });

  it.each([null, undefined, 42, {}, ["uoe-1"]])("edge: entrada no string %j no lanza", (v) => {
    // Act
    const out = schemaGuide(v as unknown as string);

    // Assert
    expect(out).toContain("Unknown or unsupported part");
  });

  it.each(PARTS_OK)("valid: %s incluye JSON Schema y taxonomía", (part) => {
    // Act
    const out = schemaGuide(part);

    // Assert
    expect(out).toContain('JSON Schema of "content"');
    expect(out).toContain("Tag taxonomy:");
    expect(out).toContain("RoadToC1 exercise format");
  });
});
