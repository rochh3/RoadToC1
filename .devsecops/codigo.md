# Estándar de Código — RoadToC1

Amplía el estándar común del plugin (`code-standards.md`). Aquí va solo lo específico de este proyecto;
si algo contradice al común, manda esto.

## Arquitectura y patrones obligatorios

- Monorepo npm: `packages/shared` (esquemas Zod, corrección, escala; sin dependencias de Node ni del DOM),
  `apps/server` (Hono + `node:sqlite` + servidor MCP), `apps/web` (React + Vite).
- Los tipos de la API viven en `packages/shared/src/api.ts`; servidor y web los comparten.
- Cambios de BD solo con una migración nueva en `apps/server/migrations/NNN_*.sql` (nunca editar una ya aplicada).
- Todo lo que llega de Claude (MCP) se valida con Zod antes de guardarse.
- El servidor solo escucha en `127.0.0.1` y comprueba el `Host`.
- En `mcp.ts` nada de `console.log`: stdout es el transporte JSON-RPC (diagnósticos a stderr).

## Prohibido en este proyecto

- `dangerouslySetInnerHTML` o pintar HTML que venga de Claude, de PDFs o del usuario: el Markdown se renderiza a nodos React.
- Usar la API de pago de Anthropic: Claude entra solo por el canal de Claude Code.
- Nombres de fichero elegidos por el cliente: los genera el servidor.

## Código de terceros

- No hay código de terceros copiado en el repo.
