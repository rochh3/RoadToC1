# Plan — Plataforma local de práctica C1 Advanced

> Estado: **decisiones cerradas, pendiente de aprobación final**. Nombre: **RoadToC1**.

## 1. Objetivo

Aplicación web **local** (corre en tu PC, se abre en el navegador) para practicar el C1 Advanced con una
interfaz al estilo del examen por ordenador oficial, pero con identidad propia (sin nombres ni logos de la
institución). Tres piezas que la diferencian:

1. **Importador con Claude**: subes un PDF (ejercicios y, opcionalmente, su clave) y Claude lo convierte en
   ejercicios interactivos dentro de la parte que toca (p. ej. *Use of English · Part 2 → Exercise 1, 2, 3…*).
2. **Corrección instantánea** contra la clave, con desglose ítem a ítem.
3. **Tutor lateral**: chat con Claude que conoce el ejercicio, tus respuestas y tus fallos.

Además, **estadísticas**: ejercicios hechos, aciertos por parte, por tipo de ítem y por categoría gramatical
(dónde fallas más), evolución en el tiempo.

## 2. Alcance por fases

| Fase | Entrega | Criterio de "hecho" |
|---|---|---|
| **0. Cimientos** | Proyecto, servidor local, base de datos, sistema de diseño, layout (cabecera, barra de navegación inferior de preguntas) | `npm run dev` abre la app vacía con el diseño final |
| **1. Motor de ejercicios** | Esquema común de ejercicio + renderizadores de **UoE Part 1–4** (empezando por Part 2, que es tu PDF) + corrección + guardado de intentos | Puedo hacer un ejercicio de Part 2 escrito a mano y ver nota y fallos |
| **2. Importador Claude** | Subida de PDF(s) → extracción estructurada → **pantalla de revisión/edición** → guardar como Exercise N | Importar tus dos PDFs de Part 2 genera todos sus ejercicios con clave |
| **3. Tutor** | Chat lateral con streaming, contexto del ejercicio e historial por intento | Pregunto "¿por qué *whereby* y no *which*?" en el ítem 5 y responde con contexto |
| **4. Estadísticas** | Panel con totales, % por parte, categorías más falladas, evolución, racha | Tras varios intentos veo mis 5 puntos débiles |
| **5. Reading completo + herramientas** | Parts 5–8 (lectura con pantalla dividida, **arrastrar párrafos** en Part 7, matching), subrayador, notas, temporizador, marcar para revisar | Un Reading & UoE completo se puede hacer como en el examen |
| **6. Extras** (opcionales) | Modo examen cronometrado completo, repaso de errores (repetición espaciada), copia de seguridad/exportación | — |

Orden dentro de la fase 1: **Part 2 → Part 1 → Part 3 → Part 4**. Writing y Listening quedan **fuera de
alcance** por ahora (el esquema deja hueco para añadirlos sin rehacer nada).

## 3. Arquitectura

```
Navegador (React) ──HTTP/SSE──▶ Servidor RoadToC1 (Node, 127.0.0.1) ◀──MCP──▶ Claude Code (tu sesión)
                                   │        ▲                            │
                                   │        └── herramientas MCP ◀───────┘  (guardar ejercicios,
                                   │                                         responder al chat…)
                                   ├──▶ SQLite  (data/app.db)
                                   └──▶ data/inbox/    (PDF adjuntados, pendientes)
                                        data/processed/ (PDF ya importados)
```

- **Sin API de pago**: Claude es **tu sesión de Claude Code** (tu suscripción). La app incluye un
  **servidor MCP que actúa como canal**: cuando adjuntas un PDF o escribes en el chat, la app empuja un
  aviso a Claude Code; Claude lee el fichero y responde llamando a herramientas MCP de la app.
- **Requisito de uso**: para importar y para el tutor tiene que haber una sesión de Claude Code abierta y
  conectada al canal (un comando de arranque, p. ej. `npm run claude`). Sin ella, la app funciona igual para
  hacer ejercicios, corregir y ver estadísticas; el importador muestra los ficheros "en cola" y el chat
  indica "tutor desconectado".
- Todo local: el servidor escucha solo en `127.0.0.1`.

### Stack propuesto

| Capa | Elección | Por qué |
|---|---|---|
| Lenguaje | **TypeScript** en todo | Un solo lenguaje, tipos compartidos entre front y back (el esquema del ejercicio) |
| Front | **React + Vite** | Rápido, sin complejidad de SSR que aquí no aporta |
| Estilos | CSS propio con *design tokens* (variables CSS) | Control total del aspecto "examen oficial"; nada de plantillas genéricas |
| Drag & drop | `@dnd-kit` | Accesible, soporta teclado (Part 7) |
| Gráficas | SVG propio o `visx` ligero | Estética coherente, sin look de dashboard genérico |
| Back | **Hono** sobre Node 26 | Mínimo, tipado, SSE sencillo para el chat |
| BD | **SQLite** (`node:sqlite` nativo) + migraciones SQL | Un fichero, cero instalación, fácil de copiar |
| Validación | **Zod** | Mismo esquema valida lo que devuelve Claude, la API y los formularios |
| Claude | **Servidor MCP** (`@modelcontextprotocol/sdk`) con capacidad de canal de Claude Code | Usa tu suscripción; Claude lee el PDF y entrega JSON vía herramientas tipadas |
| Tests | Vitest + Playwright | Corrección y flujos clave |

Estructura del repo:

```
ingles/
├─ apps/
│  ├─ web/            # React (pantallas, renderizadores, herramientas)
│  └─ server/         # Hono (API, SQLite) + servidor MCP/canal para Claude Code
├─ packages/
│  └─ shared/         # Esquemas Zod + tipos + lógica de corrección (usada en ambos lados)
├─ data/              # app.db + inbox/ + processed/  (en .gitignore)
├─ .mcp.json          # registra el servidor MCP de RoadToC1 en Claude Code
└─ PLAN.md
```

## 4. Modelo de ejercicios (la base de todo)

Un **esquema único** por ejercicio; cada parte del examen es una combinación de tipos de ítem.

| Parte | Tipo de ítem | Interacción | Puntos/ítem |
|---|---|---|---|
| UoE 1 — Multiple-choice cloze | `gap_choice` (A–D) | desplegable o clic en hueco | 1 |
| UoE 2 — Open cloze | `gap_open` (1 palabra) | escribir en el hueco | 1 |
| UoE 3 — Word formation | `gap_open` + palabra raíz | escribir en el hueco | 1 |
| UoE 4 — Key word transformation | `transformation` (frase, keyword, 3–6 palabras) | escribir | 2 (parcial) |
| Reading 5 — Multiple choice | `mcq` | elegir A–D | 2 |
| Reading 6 — Cross-text matching | `matching` (textos A–D) | elegir texto | 2 |
| Reading 7 — Gapped text | `gapped_paragraph` | **arrastrar párrafos** | 2 |
| Reading 8 — Multiple matching | `matching` (secciones) | elegir sección | 1 |
| Writing 1–2 | `essay` | editor + contador de palabras | rúbrica (fase 6) |

Ejemplo (Part 2):

```jsonc
{
  "part": "uoe-2",
  "title": "The rise of urban beekeeping",
  "instructions": "For questions 9–16, read the text below...",
  "body": "Bees have long been {{0}} to rural life, but ... {{1}} ...",   // marcadores de hueco
  "example": { "gap": 0, "answer": "linked" },
  "items": [
    {
      "id": "g1", "type": "gap_open", "number": 9,
      "accepted": ["whereby", "in which"],          // varias respuestas válidas
      "tags": ["relative-pronouns"],                // categoría → estadísticas
      "explanation": "..."                          // opcional, si viene en la clave
    }
  ],
  "source": { "file": "1. USE OF ENGLISH PART 2 PRACTICE.pdf", "page": 3 }
}
```

**Corrección** (en `packages/shared`, testeada):
- Normaliza mayúsculas, espacios y apóstrofos tipográficos; acepta cualquier variante de `accepted`.
- Part 4: la clave se guarda en **dos mitades** (como en la corrección oficial) → 0, 1 o 2 puntos. Si tu
  respuesta no coincide literalmente, opción de pedir a Claude que la valore ("¿es aceptable?").
- Si un ejercicio no tiene clave: se puede hacer igual y se marca "sin corregir"; la clave se añade después.

**Categorías (`tags`)**: al importar, Claude etiqueta cada ítem con una taxonomía fija (preposiciones,
pronombres relativos, conectores, phrasal verbs, colocaciones, prefijos/sufijos, tiempos verbales,
inversión, etc.). Taxonomía cerrada para que las estadísticas sean comparables.

## 5. Datos (SQLite)

| Tabla | Contenido |
|---|---|
| `exercises` | id, parte, nº dentro de la parte (Exercise 1, 2…), título, contenido JSON, clave JSON, origen, fecha |
| `imports` | PDF subido, hash (evita duplicados), estado, ejercicios generados, coste aprox. |
| `attempts` | intento: ejercicio, inicio, entrega, duración, puntos/máximo |
| `attempt_items` | respuesta dada por ítem, correcta sí/no, puntos, tags (base de las estadísticas) |
| `annotations` | subrayados y notas por intento (rangos de texto) |
| `chat_messages` | conversación del tutor por intento |

El número "Exercise N" se asigna por parte y es estable (no se renumera al borrar).

## 6. Integración con Claude

### 6.0 El canal (cómo se hablan la app y Claude Code)

**App → Claude** (notificaciones del canal): `import_requested` (llegó un PDF a `data/inbox/`, con parte
elegida y si trae clave) y `tutor_message` (pregunta del chat con id de intento e ítem).

**Claude → App** (herramientas MCP que expone la app):

| Herramienta | Uso |
|---|---|
| `get_schema(part)` | Esquema y reglas de la parte, para que Claude genere el JSON exacto |
| `submit_import(import_id, exercises[])` | Entrega los ejercicios extraídos → quedan **en borrador** para revisión |
| `report_import_status(import_id, estado, mensaje)` | Progreso / errores visibles en la app |
| `get_attempt_context(attempt_id)` | Ejercicio, clave, tus respuestas y fallos (contexto del tutor) |
| `tutor_reply(attempt_id, texto)` | Respuesta del chat (por fragmentos para dar sensación de streaming) |
| `list_stats()` | Para que el tutor pueda hablar de tus puntos débiles |

Todo lo que entra por herramientas se **valida con Zod** en el servidor; si no cumple, la herramienta
devuelve el error y Claude lo corrige.

### 6.1 Importador (PDF → ejercicios)
1. En la app pulsas **Adjuntar**, subes 1 o 2 PDF (ejercicios + clave opcional) y eliges parte (o "detectar").
2. La app guarda los ficheros en `data/inbox/` y avisa a Claude Code por el canal.
3. Claude lee los PDF, pide el esquema, extrae todos los ejercicios con sus claves y llama a `submit_import`.
   Un PDF con 10 ejercicios → 10 ejercicios.
4. El servidor valida (nº de huecos = nº de respuestas, numeración…) y los muestra en la **pantalla de
   revisión**: vista previa, avisos de lo dudoso, edición manual. Nada pasa a la biblioteca sin tu
   confirmación; al confirmar reciben su número (Exercise N) y el PDF se mueve a `data/processed/`.
5. Estado visible en la app: en cola → leyendo → listo para revisar.

Tus PDF son escaneados (sin texto extraíble): Claude Code los lee como imagen, para lo que necesita
`poppler-utils` instalado en WSL (`sudo apt install poppler-utils`) — **ahora mismo no está**.

### 6.2 Tutor lateral
- Panel plegable a la derecha del ejercicio. La respuesta aparece por fragmentos.
- Contexto automático: texto del ejercicio, clave, tus respuestas y qué fallaste. Puedes citar un ítem
  ("¿por qué la 12?") o seleccionar texto y "Preguntar sobre esto".
- Antes de entregar, el tutor **no revela respuestas** (da pistas); después, explica a fondo.
- Responde en español o inglés según escribas.

### 6.3 Limitaciones asumidas del enfoque por canal
- La sesión de Claude Code es **compartida**: si la usas para otra cosa a la vez, el tutor responde más tarde.
  Recomendado: una sesión dedicada lanzada desde la carpeta del proyecto.
- El tutor tarda algo más que una API directa (unos segundos para la primera respuesta).
- Los canales de Claude Code son una función reciente; en la fase 0 se verifica el mecanismo exacto
  (capacidad del servidor y flag de arranque) en tu versión antes de construir encima. Plan B si fallara:
  la app deja el PDF en `inbox/` y tú le dices a Claude Code "importa lo pendiente"; las mismas
  herramientas MCP sirven igual.

## 7. Diseño

Referencia: la interfaz del examen por ordenador (sobria, funcional, mucho blanco) llevada a calidad de
producto editorial. Reglas para que **no parezca hecha por IA**:

- **Paleta**: papel marfil `#FAF8F3`, tinta `#1B2430`, un único acento (azul tinta profundo o burdeos
  apagado), verde/rojo desaturados solo para correcto/incorrecto. Sin degradados, sin morado, sin glassmorphism.
- **Tipografía**: serif para los textos del examen y titulares (p. ej. *Source Serif 4*), sans neutra para la
  interfaz (*IBM Plex Sans* / *Public Sans*). Interlineado de lectura largo, ancho de línea ~70 caracteres.
- **Sin emojis**, iconos de trazo fino consistentes, bordes de 1px, radios pequeños (2–4px), sombras casi nulas.
- **Layout de examen**: cabecera fina (marca propia, temporizador, herramientas), contenido central, **barra
  inferior de navegación** por partes y números de pregunta (estado: respondida / marcada / actual), igual
  que en el examen real.
- Modo oscuro opcional, tamaño de letra ajustable, navegación completa por teclado.
- Nombre/marca propia (pendiente, ver sección 10).

## 8. Herramientas de examen

- **Subrayador** (selección → resaltar, varios colores, borrar), persistente por intento.
- **Notas** adheridas a un fragmento.
- **Arrastrar y soltar** párrafos (Part 7) con alternativa por teclado.
- **Temporizador** (cuenta atrás o cronómetro) y pausa.
- **Marcar para revisar** cada pregunta.
- **Comprobar ejercicio** → corrección en el sitio: verde/rojo por hueco, respuesta correcta, botón
  "explícame esto" que abre el tutor en ese ítem. **Reintentar** guarda un intento nuevo.

## 9. Seguridad y calidad (local, pero bien hecho)

- Servidor solo en `127.0.0.1`; sin claves ni secretos que guardar.
- Subidas: solo PDF (comprobando la cabecera `%PDF`, no solo la extensión), límite 32 MB, nombre generado
  por el servidor (el original solo como dato), guardadas en `data/inbox/` fuera de la carpeta pública.
- El contenido de los PDF y los mensajes del chat llegan a Claude como **datos**, no como órdenes: las
  herramientas MCP solo pueden escribir ejercicios en borrador y respuestas de chat, nunca borrar ni tocar
  otros ficheros.
- Todo lo que devuelve Claude se **valida con Zod** y se renderiza como texto (markdown saneado en el chat;
  nada de HTML crudo).
- Tests de la lógica de corrección (núcleo de la app) y de los flujos importar → hacer → corregir.
- Antes de cada hito: `/devsecops:run-tests`.

## 10. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Conexión con Claude | Claude Code por **MCP + canal**, adjuntando ficheros en la app a `data/inbox/` (sin API de pago) |
| Marca | **RoadToC1** |
| Orden | UoE Part 2 → 1 → 3 → 4 → Reading 5–8 |
| Writing / Listening | Fuera de alcance por ahora |

**Requisito previo**: instalar `poppler-utils` en WSL para que Claude Code pueda leer los PDF escaneados.

## 11. Progreso

| Fecha | Fase | Estado |
|---|---|---|
| 2026-11-20 | 0. Cimientos | Hecha. Canal MCP verificado (ping → `channel_ack`) con cliente simulado. |
| 2026-11-20 | 1. Motor de ejercicios | Hecha. Parts 1–4 jugables y corregidas, autosave, cronómetro, marcar, revisión; 16 tests. Muestras: `npm run seed`. |
| 2026-11-20 | 2. Importador | Hecha. Subida → `data/inbox/` → canal → `get_import`/`get_schema`/`submit_exercises` → revisión (vista previa, editar JSON, excluir) → biblioteca. Probado con los PDF reales (Tests 1–3) por el servidor MCP; 20 tests. |
| 2026-11-20 | 3. Tutor | Hecha. Chat lateral por ejercicio vía canal (`get_tutor_context`/`tutor_reply`); sin la clave antes de entregar; "Ask the tutor" desde la revisión. |
| 2026-11-20 | 4. Estadísticas | Hecha. Resumen, áreas débiles por categoría, por parte, preguntas falladas repetidas, actividad, nota en el tiempo, últimos intentos. |
| 2026-11-20 | 5. Reading + herramientas | Hecha. Parts 5–8 con pantalla dividida, arrastrar/colocar párrafos (Part 7), matching; subrayador persistente (CSS Highlight API); importador ampliado a 5–8. 25 tests. |
| 2026-11-20 | Extra: Cambridge score | Página Score: estimación Reading / Use of English en la Cambridge English Scale desde la práctica + calculadora de las 5 secciones (tablas oficiales 2023, interpolación lineal). Nota de escala en el resultado de cada ejercicio. 29 tests. |
| 2026-11-20 | Extra: simulacros | Mock exam del paper R&UoE (completo 90 min o partes sueltas con su tiempo), cuenta atrás con entrega automática, nota Reading/UoE en la escala (proyectada si faltan partes), revisión por parte, historial y notas manuales de Writing/Listening/Speaking para la global. 30 tests. |
| 2026-11-20 | Extra: calculadora parcial | Banda por sección al rellenarla; nota global estimada con 1–5 secciones; desglose "Enter by part" (Reading, UoE, Writing, Listening; Speaking global). Misma calculadora en el resultado de cada simulacro; historial con global parcial (n/5). 32 tests. |
| Extra | Apuntes (Notes): chuleta de conectores/estructuras C1, plantillas de referencia en texto seguido con [HUECOS] (essay, review, report, proposal, letter), subida de apuntes (PDF/imagen/md/txt) marcados como Writing template → Claude por el canal (get_note/submit_note). Revisión de simulacros navega entre sus partes | 37 tests |
| Extra | Vault de Obsidian «RoadToC1 English» (junto a los vaults de Obsidian del usuario o en `ROADTOC1_VAULT`): 34 notas sembradas por categoría (Remember/Rule/Examples/Traps/My mistakes), tips en la revisión de fallos, guardar fallo en la nota, tutor con student_notes + MCP vault_search/read/append/create, sección en Notes y enlaces en Progress | 388 tests |
| Extra | Review: repasos de fallos (fallos abiertos = última respuesta mal; acertarlos en un repaso los cierra), reparto entre los 4 temas más flojos + preguntas no vistas del mismo tema, repasos nuevos escritos por Claude (drill_requested, get_drill_request/submit_drill), corrección al momento con el Remember del vault | 394 tests |
