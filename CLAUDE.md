## Workflow de calidad pre-commit (plugin devsecops)

Este proyecto usa el plugin `devsecops` para seguridad y tests en local. Úsalo como ayuda,
no como barrera — el desarrollador siempre decide cuándo commitear. La única excepción son los **secretos**:
un commit que contenga claves o tokens se bloquea (Gitleaks antes de cada `git commit`; se desactiva con
`"commit_guard": false` en `.devsecops/config.json`).

| Comando | Cuándo | Qué hace |
|---|---|---|
| `/devsecops:setup` | Una vez | Prepara el proyecto e instala las herramientas |
| `/devsecops:run-tests` | Antes de commitear | Escáneres + tests + filtrado de falsos positivos + viewer (`security`, `tests` o `adversarial` para una sola parte; con `auto`, escribe los tests que faltan) |
| `/devsecops:tests` | Al programar | Crear, mejorar o diagnosticar tests |
| `/devsecops:cycle` | Cuando quieres que lo haga todo solo | Ciclo automático por fases (`prepare` → `security` → `tests` → `complete` → `attack` → `verify` → `report`); admite una fase, `only`, `quick`/`normal`/`thorough`, `reset` y `resume`. Se sigue y se controla desde el visor (pestaña «Ciclo») |
| `/devsecops:pentest` | Sesión dedicada | Ataca la app en local (DAST) por fases y entrega un informe. Solo local; tarda y gasta tokens |
| `/devsecops:commit` | Al terminar | Estado del último informe y mensaje de commit sugerido |
| `/devsecops:viewer` | Para abrir el panel | Abre el visor del proyecto en el navegador y da el enlace (informes, mapa, ciclo, pentest) |

Para lo demás basta con pedirlo: "explícame este hallazgo", "¿por qué falla este test?", "revisa este fichero".

Estándares: los comunes van en el plugin; los de este proyecto, en `.devsecops/testing.md` y `.devsecops/codigo.md`.
Informes: `.devsecops/reports/<fecha>/`, **solo en local** (fuera de git: contienen las vulnerabilidades del proyecto).
Libreta de decisiones: `.devsecops/triaje.json`, **en git**: los falsos positivos ya descartados (qué, por qué, quién y
cuándo) y la huella de los reales confirmados por el equipo, para que Claude no los revise en cada scan y todos usemos
el mismo criterio.

El plugin explica estos comandos y los recuerda cuando hace falta (lo indica en cada sesión).
