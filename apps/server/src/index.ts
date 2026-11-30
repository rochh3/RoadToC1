import { serve } from "@hono/node-server";
import { openDb } from "./db.ts";
import { createApp } from "./app.ts";
import { ensureVault } from "./vault.ts";

const PORT = Number(process.env.PORT ?? 5174);
const HOST = "127.0.0.1"; // nunca expuesto a la red

const app = createApp(openDb());

// Vault de apuntes: crea las notas que falten (nunca pisa las del alumno). Si falla, la app sigue funcionando.
try {
  const v = ensureVault();
  if (v.created.length) console.log(`Vault de apuntes: ${v.created.length} notas nuevas en ${v.root}`);
} catch (e) {
  console.error("No se pudo preparar el vault de apuntes:", (e as Error).message);
}

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => {
  console.log(`RoadToC1 API en http://${HOST}:${info.port}`);
});
