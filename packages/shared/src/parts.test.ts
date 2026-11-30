import { describe, expect, it } from "vitest";
import { PARTS, PART_IDS, isPartId } from "./parts.ts";

describe("catálogo de partes", () => {
  it("PART_IDS y PARTS tienen las mismas claves y cada id coincide", () => {
    expect(Object.keys(PARTS).sort()).toEqual([...PART_IDS].sort());
    for (const id of PART_IDS) expect(PARTS[id].id).toBe(id);
    expect(PART_IDS).toHaveLength(8);
  });

  it("negocio: los rangos de preguntas son contiguos de 1 a 56 y Part 2 es 9–16", () => {
    let next = 1;
    for (const id of PART_IDS) {
      const [a, b] = PARTS[id].questions;
      expect(a).toBe(next);
      expect(b).toBeGreaterThanOrEqual(a);
      next = b + 1;
    }
    expect(next - 1).toBe(56);
    expect(PARTS["uoe-2"].questions).toEqual([9, 16]);
  });

  it("negocio: marksPerItem es 2 en uoe-4, reading-5, 6 y 7 y 1 en el resto", () => {
    const marks = Object.fromEntries(PART_IDS.map((id) => [id, PARTS[id].marksPerItem]));
    expect(marks).toEqual({
      "uoe-1": 1,
      "uoe-2": 1,
      "uoe-3": 1,
      "uoe-4": 2,
      "reading-5": 2,
      "reading-6": 2,
      "reading-7": 2,
      "reading-8": 1,
    });
  });

  it("isPartId acepta cada id válido", () => {
    for (const id of PART_IDS) expect(isPartId(id)).toBe(true);
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["número", 1],
    ["vacío", ""],
    ["mayúsculas", "UOE-1"],
    ["con espacio", "uoe-1 "],
    ["clave heredada", "toString"],
    ["proto", "__proto__"],
    ["array", ["uoe-1"]],
  ])("isPartId rechaza %s", (_n, v) => {
    expect(isPartId(v)).toBe(false);
  });
});
