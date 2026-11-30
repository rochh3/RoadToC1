import { describe, expect, it } from "vitest";
import { schemaGuide } from "./guides.ts";

const PARTS = ["uoe-1", "uoe-2", "uoe-3", "uoe-4", "reading-5", "reading-6", "reading-7", "reading-8"];

describe("schemaGuide", () => {
  it.each(PARTS)("incluye reglas, taxonomia y JSON Schema para %s", (part) => {
    const g = schemaGuide(part);

    expect(g).toContain("General rules");
    expect(g).toContain("Tag taxonomy:");
    expect(g).toContain('JSON Schema of "content":');
  });

  it("devuelve un mensaje con las partes soportadas cuando la parte es desconocida", () => {
    const g = schemaGuide("uoe-9");

    expect(g).toBe(`Unknown or unsupported part "uoe-9". Supported: ${PARTS.join(", ")}.`);
  });

  it.each(["", "__proto__", "constructor", "uoe-1; rm -rf /"])("no lanza con entrada rara %j", (v) => {
    expect(schemaGuide(v)).toContain("Unknown or unsupported part");
  });
});
