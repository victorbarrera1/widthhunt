# Entrega: WidthHunt 0.1.0

Fecha: 2026-12-15 · Autor: Víctor Barrera (victorbarrera1) · Estado: **listo para revisión, no publicado**

## Estado en una línea

El motor, la CLI, el servidor MCP, la documentación, la CI y las configuraciones de clientes están
hechos, y las 66 pruebas que no necesitan navegador pasan. **Nada se ha medido todavía en un
Chromium real**: el entorno de construcción no tenía Chromium y su descarga quedó bloqueada, así
que las pruebas de aceptación, la demo y la llamada MCP completa no se han podido ejecutar.

## Qué hace

Recorre anchos de pantalla (cada píxel o por muestreo con refinamiento), anchos de panel lateral e
idiomas; en cada ancho mide el control crítico dentro de la página y hace un clic de prueba de
Playwright; separa bloqueos funcionales de problemas visuales; agrupa los anchos en intervalos,
comprueba los píxeles vecinos, guarda una captura anotada y genera una prueba mínima de Playwright
por intervalo.

## Comandos

```bash
npm ci
npm run build
npm test              # sin navegador
npx playwright install chromium
npm run test:browser  # Chromium real
npm run test:mcp      # cliente MCP por stdio
npm run demo
node dist/cli.js scan --config examples/header.json --mode exact
```

## Versiones usadas

Node v22.23.5, npm 10.9.9, TypeScript 7.0.2, vitest 5.1.2, Playwright 1.66.0,
@modelcontextprotocol/sdk 1.32.2, zod 4.6.7. Linux x64.

## Resultados reales (copia limpia sacada de git, 2026-12-15)

| Comando | Resultado |
| --- | --- |
| `npm ci` | correcto, 0 vulnerabilidades |
| `npm run build` | correcto |
| `npm test` | **9 archivos, 66 pruebas, 66 pasan** (unidad 38, integración 28) |
| `npm run test:browser` | **no ejecutable**: 9 pruebas fallan con "Chromium is not installed", como está diseñado |
| `npm run test:mcp` | iniciar, listar herramientas (`scan_layout`) y llamar: correcto por stdio; la llamada responde con error de herramienta "browser unavailable", como está diseñado. Sale con código 3: **el barrido por MCP no está verificado** |
| `npm run demo` | **no ejecutable**: sale con código 3, "Chromium is not installed" |
| `widthhunt doctor` | informa "chromium: NOT AVAILABLE", código 3 |
| `npm pack --dry-run` | 49 archivos, 35,8 kB, incluye `dist/cli.js` y `dist/mcp.js` con shebang |

Las pruebas de integración usan `FixtureModelProbe`, una sonda simulada que devuelve los hechos que
la página de ejemplo está diseñada para producir. Prueban la lógica (plan, refinamiento, vecinos,
intervalos, informes, CLI y MCP), **no** que la página de ejemplo produzca esos hechos en Chromium.

## Criterios de aceptación

| Criterio | Lógica (sonda simulada) | Chromium real |
| --- | --- | --- |
| Franja 375–381 px bloqueada en ambos idiomas | pasa | pendiente |
| Franja 703–710 px bloqueada solo en español | pasa | pendiente |
| Píxeles vecinos 374/382 y 702/711 correctos | pasa | pendiente |
| Capa decorativa (540–560 px) no cuenta como bloqueo | pasa | pendiente |
| Modo muestreo declara anchos no medidos | pasa | pendiente |
| Variante corregida sin intervalos | pasa | pendiente |
| Panel lateral desplaza las franjas (615–621, 943–950 con panel 240) | pasa | pendiente |
| Captura anotada y prueba de reproducción por intervalo | archivos generados (captura simulada) | pendiente |

## Evidencia

- Salida de las pruebas: ejecutar `npm test` en la copia del ZIP.
- Ejemplo de prueba de reproducción generada: `widthhunt-out/repro/*.spec.ts` al ejecutar un barrido.
- Al ejecutar `npm run demo` con Chromium, la evidencia queda en `widthhunt-out/demo/`.
- No hay capturas reales todavía.

## Compatibilidad por cliente

| Cliente | Formato revisado | Probado en el cliente | Estado |
| --- | --- | --- | --- |
| Claude Code | `.mcp.json`, documentación oficial leída el 15 dic | no | pendiente |
| OpenAI Codex | `.codex/config.toml` (solo proyectos de confianza), documentación oficial leída el 15 dic | no | pendiente |
| Cursor | `.cursor/mcp.json`; la página de documentación redirigía a otro sitio y no se pudo releer | no | pendiente |
| Google Antigravity | `.agents/mcp_config.json`, documentación oficial leída el 15 dic | no | pendiente |

El protocolo MCP sí se probó por stdio con el cliente oficial del SDK. Eso no demuestra que
ningún cliente concreto funcione.

## Limitaciones

- Sin verificación en Chromium real (ver arriba). Es lo primero que falta.
- Un control por barrido; solo Chromium; tope de 2000 mediciones en modo exacto.
- El modo muestreo puede perder franjas más angostas que el paso (quedan listadas como no verificadas).
- Sin soporte para páginas con inicio de sesión.
- La página de ejemplo supone que el ancho del contenedor es el viewport menos el panel (sin barra
  de desplazamiento vertical); hay que confirmarlo en Chromium.

## Próxima tarea pendiente

Instalar Chromium (`npx playwright install chromium`) y ejecutar `npm run test:browser`,
`npm run demo` y `npm run test:mcp`. Si alguna franja no coincide, ajustar
`examples/site/header.html` o el motor hasta que coincidan, y registrar la evidencia aquí. Después,
probar los cuatro clientes MCP.

## Publicación en GitHub (preparado, no hecho)

- Repositorio: `victorbarrera1/widthhunt`
- Descripción corta: *Find the exact screen widths, side-panel widths and languages where a critical button stops working. CLI + MCP server, Playwright, local.*
- Temas: `accessibility`, `responsive-design`, `playwright`, `mcp`, `model-context-protocol`, `i18n`, `layout-testing`, `cli`, `chromium`, `testing`
- Ramas: `main`, `develop`; etiqueta `v0.1.0`.

## Guion de demo de 20 segundos

Ver [docs/demo-script.md](docs/demo-script.md): mover el ancho hasta 706 px en español, el botón
desaparece; cambiar a inglés en el mismo ancho, funciona; correr el barrido y mostrar
`BLOCKED 703-710px locale es`; correr la versión corregida y mostrar `Verdict: PASS`.

## Primera tarea para contribuir

Opción `--json-lines` para ver el progreso de barridos largos en CI (detalle en
[CONTRIBUTING.md](CONTRIBUTING.md)).
