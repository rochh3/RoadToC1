import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyInitialTheme } from "./theme.ts";

let doc: { documentElement: { dataset: Record<string, string> } };

const stub = (getItem: () => string | null, dark = false) => {
  vi.stubGlobal("localStorage", { getItem });
  vi.stubGlobal("matchMedia", () => ({ matches: dark }));
};

beforeEach(() => {
  doc = { documentElement: { dataset: {} } };
  vi.stubGlobal("document", doc);
});
afterEach(() => vi.unstubAllGlobals());

describe("applyInitialTheme", () => {
  it("aplica el tema guardado cuando es dark", () => {
    // Arrange
    stub(() => "dark", false);

    // Act
    applyInitialTheme();

    // Assert
    expect(doc.documentElement.dataset.theme).toBe("dark");
  });

  it("usa prefers-color-scheme dark cuando no hay valor guardado", () => {
    // Arrange
    stub(() => null, true);

    // Act
    applyInitialTheme();

    // Assert
    expect(doc.documentElement.dataset.theme).toBe("dark");
  });

  it("cae a la preferencia del sistema cuando localStorage lanza", () => {
    // Arrange
    stub(() => {
      throw new Error("blocked");
    }, false);

    // Act
    applyInitialTheme();

    // Assert
    expect(doc.documentElement.dataset.theme).toBe("light");
  });

  it("ignora un valor guardado invalido", () => {
    // Arrange
    stub(() => "<script>", true);

    // Act
    applyInitialTheme();

    // Assert
    expect(doc.documentElement.dataset.theme).toBe("dark");
  });
});
