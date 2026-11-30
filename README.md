<div align="center">

# 🎓 RoadToC1

**Tu plataforma local para preparar el C1 Advanced, con un tutor de IA que conoce tus fallos.**

Practica el *Reading and Use of English* con una interfaz que imita la del examen, mira en qué
fallas, estima tu nota en la Cambridge English Scale y repasa vocabulario. Todo en tu ordenador.

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-E36002?style=for-the-badge&logo=hono&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-Claude_Code-D97757?style=for-the-badge&logo=anthropic&logoColor=white)

![Tests](https://img.shields.io/badge/tests-813_passing-2ea44f?style=flat-square)
![License](https://img.shields.io/badge/license-AGPL--3.0-blue?style=flat-square)
![Node](https://img.shields.io/badge/node-%E2%89%A524-339933?style=flat-square&logo=node.js&logoColor=white)

<img src="docs/screenshots/home.png" alt="Pantalla principal de RoadToC1" width="900">

</div>

---

## ✨ Qué es

RoadToC1 nació para preparar el C1 Advanced con algo mejor que PDFs y hojas de respuestas: una app que
**se parece al examen real**, **corrige al instante**, **recuerda cada fallo** y te dice **qué repasar**.

- 📄 **Importa tus propios PDFs** de práctica: Claude los lee y los convierte en ejercicios interactivos.
- 🧑‍🏫 **Tutor de IA por ejercicio**: pregúntale por qué una respuesta es la correcta. Nunca te da la clave antes de entregar.
- 📊 **Estadísticas por categoría gramatical** para saber exactamente dónde pierdes puntos.
- 🔒 **100 % local**: tus datos se quedan en tu máquina (SQLite) y no hace falta una clave de API.

## 📸 Un vistazo

<table>
  <tr>
    <td width="50%">
      <h3>📖 Interfaz de examen</h3>
      Pantalla dividida para Reading, huecos para Use of English, cronómetro, subrayador,
      marcar preguntas y tamaño de letra ajustable. Cubre las Parts 1–8.
    </td>
    <td width="50%"><img src="docs/screenshots/reading.png" alt="Ejercicio de Reading Part 5"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/progress.png" alt="Página de progreso"></td>
    <td>
      <h3>📊 Dónde pierdes puntos</h3>
      Aciertos por área (collocations, passive voice, linkers…), de la más floja a la más fuerte,
      con tus propias notas al lado. Además, tiempo de práctica, racha e histórico de notas.
    </td>
  </tr>
  <tr>
    <td>
      <h3>🎯 Tu nota en la escala Cambridge</h3>
      Estimación de 142 a 210 a partir de tu práctica, con las bandas B2 / C / B / A, y una calculadora
      para las cinco secciones del examen.
    </td>
    <td><img src="docs/screenshots/score.png" alt="Estimación en la Cambridge English Scale"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/vocab.png" alt="Vocabulario por temas"></td>
    <td>
      <h3>🗂️ Vocabulario C1 por temas</h3>
      Casi 400 palabras y expresiones, con más peso en salud, aeropuertos, sociedad y moda.
      Flashcards con repetición espaciada y cuatro tipos de quiz.
    </td>
  </tr>
  <tr>
    <td>
      <h3>📝 Apuntes y Obsidian</h3>
      Plantillas de Writing (essay, review, report, proposal, letter), chuleta de conectores y una
      nota por tema gramatical que se sincroniza con tu vault de Obsidian. El tutor también las consulta.
    </td>
    <td><img src="docs/screenshots/notes.png" alt="Apuntes y plantillas de writing"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/dark.png" alt="Modo oscuro en Reading Part 7"></td>
    <td>
      <h3>🌙 Modo oscuro y simulacros</h3>
      Simulacros cronometrados del paper completo (90 min) o por partes, con entrega automática.
      Repasos que se centran en tus fallos abiertos.
    </td>
  </tr>
</table>

<div align="center">
  <h3>📱 También en el móvil</h3>
  <p>Con <code>npm run phone</code> la app se sirve en tu red local y el móvil se vincula con un PIN de 6 dígitos.</p>
  <img src="docs/screenshots/mobile.png" alt="Vista móvil" width="280">
</div>

---

## 🚀 Puesta en marcha

### Requisitos

| | |
|---|---|
| **Node.js** | 24 o superior |
| **Claude Code** | Solo para importar PDFs y usar el tutor; el resto funciona sin él |
| **poppler-utils** | Solo si tus PDFs son escaneados: `sudo apt install poppler-utils` |

### 1. Instalar y arrancar

```bash
git clone https://github.com/rochh3/RoadToC1.git
cd RoadToC1
npm install
npm run seed     # opcional: un ejercicio de muestra por parte
npm run dev      # → http://127.0.0.1:5173
```

### 2. Conectar el tutor de IA (opcional)

En otra terminal, desde la carpeta del proyecto:

```bash
npm run claude   # Claude Code con el canal de RoadToC1 activado
```

La primera vez, Claude Code te pedirá aprobar el servidor MCP `roadtoc1` (definido en `.mcp.json`) y te avisará
de que el canal es de desarrollo; acéptalo. Después comprueba la conexión en **Import → Test connection**. 🟢

### 3. Usarlo en el móvil (opcional)

```bash
npm run phone    # compila la web y la sirve en tu red local (puerto 5180)
```

Abre en el móvil la URL que aparece en la terminal y escribe el PIN. En Windows con WSL, abre antes el puerto
ejecutando `scripts/open-phone-port.ps1` como administrador. La regla solo deja pasar tráfico de la red local.

### Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | App y API en local (`:5173` / `:5174`) |
| `npm run seed` | Carga los ejercicios de muestra |
| `npm run claude` | Abre Claude Code conectado a la app (importador y tutor) |
| `npm run phone` | Sirve la app en tu red local para usarla desde el móvil |
| `npm test` | Ejecuta los 813 tests (Vitest) |
| `npm run typecheck` | Comprueba los tipos de los tres paquetes |

---

## 🏗️ Cómo funciona

```
┌──────────────┐   HTTP    ┌──────────────────┐   MCP (canal)   ┌──────────────┐
│  apps/web    │ ────────▶ │   apps/server    │ ◀─────────────▶ │ Claude Code  │
│  React 19    │           │  Hono + SQLite   │                 │ (tu sesión)  │
└──────────────┘           └──────────────────┘                 └──────────────┘
        │                           │
        └────── packages/shared ────┘   esquemas Zod, corrección, escala Cambridge, vocabulario
```

La integración con la IA **no usa la API de Anthropic**. Cuando subes un PDF o le preguntas al tutor, la app
avisa a tu sesión de Claude Code a través de un servidor MCP local. Claude responde con herramientas tipadas
(`submit_exercises`, `tutor_reply`…) y el servidor valida todo con Zod antes de guardarlo.

| Carpeta | Contenido |
|---|---|
| `packages/shared` | Catálogo de partes, taxonomía de categorías, esquema de ejercicios, corrección y vocabulario |
| `apps/server` | API Hono, SQLite (`migrations/`), servidor MCP y canal (`src/mcp.ts`) |
| `apps/web` | React: sistema de diseño (`src/styles/tokens.css`), páginas y componentes |
| `data/` | Base de datos, PDFs importados y procesados. Local y fuera de git |

---

## ⚖️ Aviso legal

- **Sin afiliación.** RoadToC1 es un proyecto personal e independiente. No está afiliado a Cambridge University
  Press & Assessment ni cuenta con su patrocinio o aval. "C1 Advanced" y "Cambridge English" son marcas de sus
  titulares y aquí solo se mencionan para describir el examen que se practica.
- **Contenido.** Los ejercicios de muestra (`npm run seed`) y el vocabulario son textos originales escritos para la
  app. El repositorio no incluye material de exámenes oficiales. Lo que importe cada usuario (PDFs, ejercicios,
  base de datos) se queda en `data/`, fuera de git, y es responsabilidad suya tener derecho a usarlo.
- **Claude.** La integración usa tu propia sesión de Claude Code a través de un servidor MCP local. Está pensada para
  uso personal: cada usuario necesita su propia cuenta.

## 📄 Licencia

[GNU AGPL-3.0](LICENSE). Si modificas RoadToC1 y lo ofreces como servicio en red, tienes que publicar el código
fuente de tu versión con la misma licencia.
