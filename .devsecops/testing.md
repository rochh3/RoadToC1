# Estándar de Tests — RoadToC1

Amplía el estándar común del plugin (`testing-base.md`). Aquí va solo lo específico de este proyecto;
si algo contradice al común, manda esto.

## Herramientas y fixtures

| Qué testear | Herramienta |
|---|---|
| Lógica pura (`packages/shared`: corrección, escala Cambridge, esquemas Zod) | Vitest, llamada directa a las funciones |
| API HTTP (`apps/server`) | `createApp(db)` + `app.request(...)` de Hono, con BD SQLite temporal (`ROADTOC1_DATA` → `mkdtemp`) |
| Canal de Claude / herramientas MCP | Llamar a los módulos (`channel.takePending`, `imports.submitDrafts`, `notes.submitNote`…) sobre la misma BD |

Todas las peticiones de test llevan `Host: 127.0.0.1` (el servidor rechaza cualquier otro Host).

## Qué se puede mockear

- Nada de la BD: siempre SQLite real en una carpeta temporal.
- `pdfinfo` (poppler) puede faltar: el código ya tolera que no esté.
- Claude Code no se ejecuta en tests: se simula su lado llamando a las funciones que usan las herramientas MCP.

## Escenarios obligatorios por módulo

### Corrección (`grading.ts`)

| Escenario | Obligatorio |
|---|---|
| Respuestas normalizadas (mayúsculas, espacios, apóstrofos) | ✓ |
| Part 4: medios puntos, 3–6 palabras, contracciones cuentan 2 | ✓ |

### Importaciones y apuntes

| Escenario | Obligatorio |
|---|---|
| Fichero que no es lo que dice (cabecera real, no extensión) → 400 | ✓ |
| Lo que devuelve Claude se valida antes de guardarse | ✓ |

## Superficie de ataque

| Punto de entrada | Qué recibe | Trampas obligatorias |
|---|---|---|
| `POST /api/imports`, `POST /api/notes/upload` | Ficheros (PDF, imagen, texto) | Tipo falso, tamaño, nombres con rutas (`../`), texto no UTF-8 |
| `PUT /api/attempts/:id`, `POST /api/mocks` … | JSON del navegador | Ids no numéricos, campos de más, tamaños grandes |
| Herramientas MCP (`submit_exercises`, `submit_note`, `tutor_reply`) | JSON generado por Claude a partir de PDFs | Contenido que no cumple el esquema; Markdown con HTML (se pinta sin HTML) |
| Cabecera `Host` | Cualquier valor | DNS rebinding → 403 |
