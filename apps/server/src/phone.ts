/**
 * Modo móvil: `npm run phone`. Sirve la web compilada y la API en la wifi de casa (0.0.0.0) con emparejamiento
 * por código (ver lan.ts). `npm run dev` sigue siendo solo local.
 */
import { serve } from "@hono/node-server";
import QRCode from "qrcode";
import { DATA_DIR, ROOT, openDb } from "./db.ts";
import { ensureVault } from "./vault.ts";
import { createLanApp, deviceToken, lanAddress, newPin } from "./lan.ts";
import { join } from "node:path";

const PORT = Number(process.env.PHONE_PORT ?? 5180);
const ip = lanAddress();
const publicUrl = ip ? `http://${ip}:${PORT}` : undefined;
const pin = newPin();

const db = openDb();
try {
  ensureVault();
} catch (e) {
  console.error("No se pudo preparar el vault de apuntes:", (e as Error).message);
}

const app = createLanApp(db, { webDir: join(ROOT, "apps/web/dist"), token: deviceToken(DATA_DIR), pin, publicUrl });

serve({ fetch: app.fetch, port: PORT, hostname: "0.0.0.0" }, async () => {
  console.log(`\nRoadToC1 en el ordenador: http://localhost:${PORT}`);
  if (!publicUrl) return console.log("No encuentro la IP de la wifi: ¿estás conectado?");
  console.log(`En el móvil (misma wifi): ${publicUrl}`);
  console.log(`Código para emparejar:    ${pin}   (solo la primera vez en cada móvil)\n`);
  console.log(await QRCode.toString(`${publicUrl}/pair?code=${pin}`, { type: "terminal", small: true }));
});
