import { describe, expect, it } from "vitest";
import { GENRES, GENRE_LABEL, PLACEHOLDER_RE, isGenre, NOTE_KINDS } from "./notes.ts";

describe("notes (adversarial)", () => {
  it.each([
    ["__proto__", "__proto__"],
    ["constructor", "constructor"],
    ["toString", "toString"],
    ["mayusculas", "ESSAY"],
    ["con espacio", "essay "],
    ["nulo", null],
    ["numero", 0],
    ["array", ["essay"]],
    ["objeto", { toString: () => "essay" }],
    ["NUL", "essay\x00"],
  ])("seguridad: isGenre rechaza %s cuando no es un genero exacto", (_id, value) => {
    // Act
    const result = isGenre(value);

    // Assert
    expect(result).toBe(false);
  });

  it("seguridad: GENRE_LABEL solo tiene claves de generos validos cuando se enumera", () => {
    // Act
    const keys = Object.keys(GENRE_LABEL).sort();

    // Assert
    expect(keys).toEqual([...GENRES].sort());
    expect(NOTE_KINDS).toEqual(["writing-template", "note"]);
  });

  it.each([
    ["minuscula", "[introduce tema]"],
    ["vacio", "[]"],
    ["salto de linea", "[TEMA\nOTRO]"],
    ["sin cierre", "[TEMA sin cerrar"],
    ["numero", "[123]"],
  ])("edge: PLACEHOLDER_RE no marca %s cuando no es un hueco", (_id, text) => {
    // Act
    const found = text.match(PLACEHOLDER_RE);

    // Assert
    expect(found).toBeNull();
  });

  it("edge: PLACEHOLDER_RE admite tildes y Ñ cuando empiezan el hueco", () => {
    // Arrange
    const text = "[ÁNGULO, ej: x] y [ÑANDÚ] y [Úl] y [ünico]";

    // Act
    const found = text.match(PLACEHOLDER_RE);

    // Assert
    expect(found).toEqual(["[ÁNGULO, ej: x]", "[ÑANDÚ]", "[Úl]"]);
  });

  it("seguridad: PLACEHOLDER_RE devuelve el HTML tal cual como texto cuando va dentro de un hueco", () => {
    // Arrange
    const text = '[TEMA <img src=x onerror=alert(1)>] y <script>[X]</script>';

    // Act
    const found = text.match(PLACEHOLDER_RE);

    // Assert
    expect(found).toEqual(["[TEMA <img src=x onerror=alert(1)>]", "[X]"]);
  });

  it("abuse: PLACEHOLDER_RE termina en tiempo acotado cuando hay muchos corchetes sin cerrar", () => {
    // Arrange
    const text = "[A".repeat(20000);
    const start = Date.now();

    // Act
    const found = text.match(PLACEHOLDER_RE);

    // Assert
    expect(found).toBeNull();
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it("abuse: PLACEHOLDER_RE no se queda con estado entre llamadas cuando se usa repetidamente", () => {
    // Arrange
    const text = "[UNO] [DOS]";

    // Act
    const first = text.match(PLACEHOLDER_RE);
    const second = text.match(PLACEHOLDER_RE);

    // Assert
    expect(first).toEqual(["[UNO]", "[DOS]"]);
    expect(second).toEqual(first);
  });
});
