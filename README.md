# RoadToC1

Plataforma local de práctica para el C1 Advanced. Plan completo en [PLAN.md](PLAN.md).

## Arrancar

```bash
npm install
npm run seed       # (opcional) un ejercicio de muestra por parte
npm run dev        # app en http://127.0.0.1:5173 (API en :5174)
```

Para importar PDFs y usar el tutor, en otra terminal y desde esta carpeta:

```bash
npm run claude     # Claude Code con el canal de RoadToC1 activado
```

La primera vez Claude Code pedirá aprobar el servidor MCP `roadtoc1` (definido en `.mcp.json`) y avisará de que
el canal es de desarrollo; acéptalo. Comprueba la conexión en **Import → Test connection**.

Requisito para PDF escaneados: `sudo apt install poppler-utils`.

## Estructura

| Carpeta | Contenido |
|---|---|
| `packages/shared` | Catálogo de partes, taxonomía de categorías, esquema Zod de ejercicios, corrección (+ tests) |
| `apps/server` | API Hono, SQLite (`migrations/`), servidor MCP + canal (`src/mcp.ts`) |
| `apps/web` | React: diseño (`src/styles/tokens.css`), páginas y componentes |
| `data/` | `app.db`, `inbox/` (PDF pendientes), `processed/` — local, fuera de git |

## Comandos

```bash
npm test           # tests (vitest)
npm run typecheck  # tipos de los tres paquetes
```

## Aviso legal

- **No afiliado.** RoadToC1 es un proyecto personal e independiente; no está afiliado, patrocinado ni avalado por
  Cambridge University Press & Assessment. "C1 Advanced" y "Cambridge English" son marcas de sus titulares y se
  mencionan solo para describir el examen al que se orienta la práctica.
- **Contenido.** Los ejercicios de muestra (`npm run seed`) y el vocabulario son textos originales escritos para la
  app. El repositorio no incluye material de exámenes oficiales: lo que cada usuario importe (PDF, ejercicios,
  base de datos) se queda en `data/`, fuera de git, y es responsabilidad suya tener derecho a usarlo.
- **Claude.** La integración usa tu propia sesión de Claude Code a través de un servidor MCP local; está pensada para
  uso personal y cada usuario necesita su propia cuenta.

## Licencia

[GNU AGPL-3.0](LICENSE). Si modificas RoadToC1 y lo ofreces como servicio en red, debes publicar el código fuente
de tu versión bajo la misma licencia.
