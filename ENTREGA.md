# Entrega: WidthHunt 0.1.0

Fecha: 2026-12-15 · Autor: Víctor Barrera (victorbarrera1) · Estado: **subido a GitHub como repositorio privado, no público**

## Estado en una línea

El motor, la CLI, el servidor MCP, la documentación, la CI y las configuraciones de clientes están
hechos. En la CI de GitHub, con Chromium real, pasan las 66 pruebas sin navegador, las 9 pruebas de
aceptación, la llamada MCP por stdio y la demo, en Node 22 y Node 24. Los cuatro clientes MCP
siguen sin probar.

## Verificación en Chromium real (CI de GitHub, 2026-12-15)

Ejecución 49575544154 en `main`, ubuntu-latest, Chrome Headless Shell 160.0.8195.19
(Playwright chromium-headless-shell v1259). Resultado: **correcto en Node 22 y Node 24**.

| Paso | Resultado (Node 24) |
| --- | --- |
| `npm test` | 9 archivos, 66 pruebas, todas pasan |
| `npm run test:browser` | 9 de 9 pasan (266 s): franjas 375–381 y 703–710 solo en español, vecinos, capa decorativa, franja visual, variante corregida, muestreo y panel |
| `npm run test:mcp` | iniciar, listar `scan_layout` y llamar: `es 703-710 blocked`, inglés pasa en los mismos anchos (32 anchos medidos) |
| `npm run demo` | pasa: a 706 px «Guardar cambios» queda bloqueado y «Save» funciona; la versión corregida da `verdict: pass` |

La evidencia de la demo (capturas anotadas y pruebas de reproducción) queda como artefacto
`widthhunt-out-node24` de esa ejecución, durante 7 días.

La sección siguiente es la verificación local anterior, sin Chromium.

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
| `npm run test:browser` | **no ejecutable en local**: 9 pruebas fallan con "Chromium is not installed", como está diseñado (en la CI pasan) |
| `npm run test:mcp` | iniciar, listar herramientas (`scan_layout`) y llamar: correcto por stdio; sin Chromium la llamada responde "browser unavailable" y sale con código 3 (en la CI el barrido pasa) |
| `npm run demo` | **no ejecutable en local**: sale con código 3, "Chromium is not installed" (en la CI pasa) |
| `widthhunt doctor` | informa "chromium: NOT AVAILABLE", código 3 |
| `npm pack --dry-run` | 49 archivos, 35,8 kB, incluye `dist/cli.js` y `dist/mcp.js` con shebang |

Las pruebas de integración usan `FixtureModelProbe`, una sonda simulada que devuelve los hechos que
la página de ejemplo está diseñada para producir. Prueban la lógica (plan, refinamiento, vecinos,
intervalos, informes, CLI y MCP), **no** que la página de ejemplo produzca esos hechos en Chromium.

## Criterios de aceptación

| Criterio | Lógica (sonda simulada) | Chromium real (CI) |
| --- | --- | --- |
| Franja 375–381 px bloqueada en ambos idiomas | pasa | pasa |
| Franja 703–710 px bloqueada solo en español | pasa | pasa |
| Píxeles vecinos 374/382 y 702/711 correctos | pasa | pasa |
| Capa decorativa (540–560 px) no cuenta como bloqueo | pasa | pasa |
| Modo muestreo declara anchos no medidos | pasa | pasa |
| Variante corregida sin intervalos | pasa | pasa |
| Panel lateral desplaza las franjas (615–621, 943–950 con panel 240) | pasa | pasa |
| Captura anotada y prueba de reproducción por intervalo | archivos generados (captura simulada) | pasa (archivos de más de 1 kB) |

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

- Verificado en Chromium real solo en Linux (CI); falta probar en macOS y Windows.
- Un control por barrido; solo Chromium; tope de 2000 mediciones en modo exacto.
- El modo muestreo puede perder franjas más angostas que el paso (quedan listadas como no verificadas).
- Sin soporte para páginas con inicio de sesión.

## Próxima tarea pendiente

Probar los cuatro clientes MCP (Claude Code, Codex, Cursor y Antigravity) con
`examples/clients/` y registrar versión, sistema y resultado en `examples/clients/README.md`.

## Publicación en GitHub

- Repositorio privado: `victorbarrera1/widthhunt` (subido el 2026-12-15 con `main` y `develop`).
- La etiqueta `v0.1.0` existe en local pero el servidor rechazó subirla; se sube con `git push origin v0.1.0`.
- Pendiente de tu decisión: hacerlo público.
- Descripción corta: *Find the exact screen widths, side-panel widths and languages where a critical button stops working. CLI + MCP server, Playwright, local.*
- Temas: `accessibility`, `responsive-design`, `playwright`, `mcp`, `model-context-protocol`, `i18n`, `layout-testing`, `cli`, `chromium`, `testing`

## Guion de demo de 20 segundos

Ver [docs/demo-script.md](docs/demo-script.md): mover el ancho hasta 706 px en español, el botón
desaparece; cambiar a inglés en el mismo ancho, funciona; correr el barrido y mostrar
`BLOCKED 703-710px locale es`; correr la versión corregida y mostrar `Verdict: PASS`.

## Primera tarea para contribuir

Opción `--json-lines` para ver el progreso de barridos largos en CI (detalle en
[CONTRIBUTING.md](CONTRIBUTING.md)).
