import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "./api.ts";

const stubFetch = (res: Partial<Response>) => {
  const f = vi.fn().mockResolvedValue(res);
  vi.stubGlobal("fetch", f);
  return f;
};

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("devuelve el JSON y llama a /api con Accept cuando la respuesta es ok", async () => {
    // Arrange
    const f = stubFetch({ ok: true, json: async () => ({ a: 1 }) });

    // Act
    const r = await api<{ a: number }>("/x");

    // Assert
    expect(r).toEqual({ a: 1 });
    expect(f).toHaveBeenCalledWith("/api/x", { headers: { Accept: "application/json" } });
  });

  it("añade Content-Type JSON cuando hay body", async () => {
    // Arrange
    const f = stubFetch({ ok: true, json: async () => ({}) });

    // Act
    await api("/x", { method: "POST", body: "{}" });

    // Assert
    const init = f.mock.calls[0]![1] as RequestInit;
    expect(init.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json" });
  });

  it("lanza ApiError con status y mensaje cuando la respuesta falla con JSON", async () => {
    // Arrange
    stubFetch({ ok: false, status: 400, statusText: "Bad Request", json: async () => ({ error: "invalid data" }) });

    // Act
    const p = api("/x");

    // Assert
    await expect(p).rejects.toMatchObject({ status: 400, message: "invalid data" });
    await expect(p).rejects.toBeInstanceOf(ApiError);
  });

  it("usa statusText cuando el cuerpo de error no es JSON", async () => {
    // Arrange
    stubFetch({
      ok: false,
      status: 502,
      statusText: "Bad Gateway",
      json: async () => {
        throw new SyntaxError("no json");
      },
    });

    // Act
    const p = api("/x");

    // Assert
    await expect(p).rejects.toMatchObject({ status: 502, message: "Bad Gateway" });
  });
});
