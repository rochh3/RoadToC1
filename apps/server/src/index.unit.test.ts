import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-index-"));
process.env.ROADTOC1_DATA = dir;

const serve = vi.fn();
vi.mock("@hono/node-server", () => ({ serve }));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("index (arranque del servidor)", () => {
  beforeEach(() => {
    vi.resetModules();
    serve.mockClear();
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.PORT;
    vi.restoreAllMocks();
  });

  it("valid: escucha en 127.0.0.1 y puerto 5174 por defecto", async () => {
    delete process.env.PORT;

    await import("./index.ts");

    expect(serve).toHaveBeenCalledTimes(1);
    const opts = serve.mock.calls[0]![0];
    expect(opts.hostname).toBe("127.0.0.1");
    expect(opts.port).toBe(5174);
    expect(typeof opts.fetch).toBe("function");
  });

  it("valid: usa el puerto de la variable PORT", async () => {
    process.env.PORT = "6123";

    await import("./index.ts");

    expect(serve.mock.calls[0]![0].port).toBe(6123);
  });

  it("seguridad: nunca se expone a la red aunque se pida otro host", async () => {
    process.env.HOST = "0.0.0.0";

    await import("./index.ts");

    expect(serve.mock.calls[0]![0].hostname).toBe("127.0.0.1");
    delete process.env.HOST;
  });

  it("valid: el handler registrado rechaza un Host no local y acepta el local", async () => {
    await import("./index.ts");
    const { fetch } = serve.mock.calls[0]![0];

    const bad = await fetch(new Request("http://evil.example/api/health", { headers: { Host: "evil.example" } }));
    const good = await fetch(new Request("http://127.0.0.1/api/health", { headers: { Host: "127.0.0.1" } }));

    expect(bad.status).toBe(403);
    expect(good.status).toBe(200);
  });

  it("valid: el callback de arranque escribe la URL en consola", async () => {
    await import("./index.ts");
    const cb = serve.mock.calls[0]![1];

    cb({ port: 5174 });

    expect(console.log).toHaveBeenCalledWith("RoadToC1 API en http://127.0.0.1:5174");
  });

  it("edge: PORT no numérico produce NaN (no se valida hoy)", async () => {
    process.env.PORT = "abc";

    await import("./index.ts");

    expect(serve.mock.calls[0]![0].port).toBeNaN();
  });
});
