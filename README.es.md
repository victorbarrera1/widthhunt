# WidthHunt

**Encuentra los anchos de pantalla, los anchos de panel lateral y los idiomas exactos en los que un botón crítico deja de funcionar.**

[English](README.md) · [Configuración](docs/config.md) · [Arquitectura](docs/architecture.md) · [Alternativas](docs/alternatives.md) · [Hoja de ruta](ROADMAP.md)

![demo de widthhunt en la terminal](docs/demo.gif)

Un botón de guardar que funciona a 375, 768 y 1280 px puede desaparecer entre 703 y 710 px, solo
en español y solo con el panel lateral abierto. Las capturas por puntos de quiebre no ven franjas
así. WidthHunt recorre cada píxel (o muestrea y refina), en cada idioma y ancho de panel que le
indiques, hace clic en el control como lo hace Playwright y te dice dónde falla, por qué y cómo
reproducirlo.

- **Funcional, no solo visual:** un clic de prueba de Playwright comprueba que el control recibe el evento.
  Un texto cortado se informa como problema visual; un botón tapado o empujado fuera se informa como bloqueo.
- **Las capas decorativas no son fallos:** una capa con `pointer-events: none` se informa solo como dato.
- **Intervalos exactos al píxel:** cada intervalo se compara con el píxel anterior y el siguiente.
- **Muestreo honesto:** el modo de muestreo lista cada ancho que no midió.
- **Algo que entregar:** una captura anotada y una prueba mínima de Playwright por intervalo.
- **Para personas, CI y agentes:** CLI con JSON versionado y códigos de salida, y una herramienta MCP, `scan_layout`.
- **Local y privado:** corre en tu equipo, sirve archivos locales en `127.0.0.1` y no envía nada a ninguna parte.

## Instalación

Necesita Node.js 22.12 o superior. WidthHunt todavía no está en npm; se instala desde el repositorio:

```bash
git clone https://github.com/victorbarrera1/widthhunt.git
cd widthhunt
npm ci
npm run build
npx playwright install chromium   # el navegador que maneja WidthHunt
npm install -g .                  # opcional: deja widthhunt y widthhunt-mcp en el PATH
widthhunt doctor                  # comprueba que Chromium arranca
```

## Uso

```bash
widthhunt scan --config examples/header.json --mode exact
```

`examples/header.json` apunta a `examples/site/header.html`, un encabezado sintético hecho para
fallar a propósito: una capa promocional tapa el botón entre 375 y 381 px, el texto en español lo
empuja fuera entre 703 y 710 px, una etiqueta se corta entre 600 y 612 px y un destello decorativo
lo cubre sin bloquearlo entre 540 y 560 px. `examples/header-fixed.json` revisa la versión corregida.

El informe se ve así (extracto; este texto lo produjo la batería de pruebas del proyecto con una
sonda simulada, porque Chromium no estaba disponible donde se armó esta versión; ver
[ENTREGA.md](ENTREGA.md)):

```text
Blocking intervals (3):
  BLOCKED 375-381px (container 375-381px)  locale en  panel 0px  [exact bounds]
    why: click-intercepted (div.promo)
    neighbours: 374px ok, 382px ok
  ...
  BLOCKED 703-710px (container 703-710px)  locale es  panel 0px  [exact bounds]
    why: not-visible
    neighbours: 702px ok, 711px ok
    same widths in en: ok at all 8 widths
    screenshot: widthhunt-out/screenshots/es-p0-blocked-703-710.png
    repro test: widthhunt-out/repro/es-p0-blocked-703-710.spec.ts

Verdict: FAIL · 3 interval(s) where the control cannot be used.
```

La salida de la herramienta está en inglés, para que sea igual en CI y en cualquier agente.

Opciones útiles: `--format json` (esquema `widthhunt/report@1`), `--locales en,es`,
`--panels 0,240`, `--min/--max/--step`, `--fail-on blocked|visual|never`, `--out <carpeta>`.
`widthhunt --help` las muestra todas.

### Códigos de salida

| Código | Significado |
| --- | --- |
| 0 | Ningún intervalo cumple `--fail-on` |
| 1 | Al menos un intervalo cumple `--fail-on` (por defecto: bloqueos) |
| 2 | Error de uso o de configuración |
| 3 | Problema del entorno: falta Chromium o la página no responde |
| 4 | No concluyente: el control nunca se encontró |
| 5 | Error interno inesperado |

## Servidor MCP

`widthhunt-mcp` es un servidor MCP por stdio con una herramienta, `scan_layout`. Recibe
`configPath` o una `config` en línea, y opcionalmente `mode`, `min`, `max`, `step`, `locales`,
`panelWidths`, `refine`, `outDir` e `includeMeasurements`. Devuelve el informe legible como texto y
el informe JSON como contenido estructurado. Los registros van a stderr.

Configuraciones listas, en la ruta que lee cada cliente:

| Cliente | Archivo |
| --- | --- |
| Claude Code | `examples/clients/claude-code/.mcp.json` → `<proyecto>/.mcp.json` |
| OpenAI Codex | `examples/clients/codex/.codex/config.toml` → `<proyecto>/.codex/config.toml` (proyectos de confianza) o `~/.codex/config.toml` |
| Cursor | `examples/clients/cursor/.cursor/mcp.json` → `<proyecto>/.cursor/mcp.json` |
| Google Antigravity | `examples/clients/antigravity/.agents/mcp_config.json` → `<workspace>/.agents/mcp_config.json` |

El protocolo se prueba de extremo a extremo por stdio (`npm run test:mcp`). Los cuatro clientes
todavía no se han probado; el estado está en [examples/clients/README.md](examples/clients/README.md).

## Desarrollo

```bash
npm ci
npm run build
npm test              # pruebas unitarias y de integración, sin navegador
npm run test:browser  # pruebas de aceptación en Chromium real
npm run test:mcp      # cliente MCP por stdio: iniciar, listar herramientas, llamar scan_layout
npm run demo          # la página defectuosa falla donde debe y la corregida pasa
```

Ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Limitaciones

- Un control por barrido. Para varios botones, usa varias configuraciones.
- Solo Chromium en 0.1.0. Firefox y WebKit pueden dibujar la misma página de otra forma.
- El modo exacto admite hasta 2000 mediciones por barrido; los rangos amplios necesitan el modo de
  muestreo, que puede perder franjas más angostas que su paso (se listan como no verificadas).
- Todavía no admite páginas con inicio de sesión.
- El ancho del panel se aplica con un parámetro de URL o una variable CSS; la app tiene que exponer uno.

## Licencia

MIT, ver [LICENSE](LICENSE).
