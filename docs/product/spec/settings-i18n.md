---
status: in-progress
owner: TBD
---

# Path — Spec de Ajustes e idioma (settings-i18n)

> **Relación con [`docs/product/functional.md §2.6`](../functional.md#26-ajustes-e-idioma-es--en):**
> contrato de aceptación para el modal global de Ajustes (Path Settings) y la
> internacionalización de la interfaz en español (`es`) e inglés (`en`).

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/37-settings-i18n.spec.ts`).

**E2E:** [`tests/e2e/37-settings-i18n.spec.ts`](../../../tests/e2e/37-settings-i18n.spec.ts)

## §1 Acceso al modal de Ajustes

- **R1:** El menú desplegable de [`AppSwitcher`](../../../src/components/AppSwitcher.tsx) incluye una acción `"Ajustes"` / `"Settings"` separada visualmente de la lista de sub-apps.
- **R2:** La paleta global `⌘K` / `Ctrl+K` también incluye una acción para abrir el modal de Ajustes.
- **R3:** Al abrir Ajustes, se muestra un diálogo modal centrado (`role="dialog"`, `aria-modal="true"`) sobre la vista actual sin navegar ni desmontar el estado de la sub-app. `Esc`, el botón de cierre o click en el backdrop lo cierran.
- **R10:** El header del modal de Ajustes muestra el logo de Path a la izquierda del título. El trigger del `AppSwitcher` muestra el logo (28 px) a la izquierda de la etiqueta de la sub-app actual. El logo es decorativo en el trigger (`alt=""`) y se etiqueta `alt="Path"` en el modal. El asset vive en `public/logo.png`.

## §2 Selector de idioma (`es` / `en`) y cobertura de UI

- **R4:** Los idiomas soportados son **Español** (`es`, default inicial) e **Inglés** (`en`).
- **R5:** El selector de idioma en Ajustes cambia todos los textos visibles de la interfaz (headers, botones, etiquetas, placeholders, mensajes de estado/error, diálogos de confirmación, filtros y menús) en Haze, Ground y Summit **sin recargar la página**.
- **R6:** Los nombres propios de las sub-apps (**Haze**, **Ground**, **Summit**) y el contenido de usuario (títulos, Markdown/MDX, nombres de proyectos/columnas/tags/vistas) no se traducen.
- **R7:** La preferencia de idioma se persiste en `localStorage["path.locale"]` y se conserva tras recargar la página.

## §3 Selector de tema y tamaño de fuente en Ajustes

- **R8:** El modal de Ajustes expone el selector de tema (`Sistema` / `Claro` / `Oscuro` o `System` / `Light` / `Dark`), sincronizado bidireccionalmente con el botón rápido de tema del header y con `localStorage["path.theme"]` (ver [`docs/ground/spec/theme.md`](../../ground/spec/theme.md) R10–R12), y el control de tamaño de fuente del editor (12–24 px, −/+), que actúa sobre `localStorage["path.editorFontSize"]` (ver `theme.md` §5).
- **R11:** El modal de Ajustes expone el selector de **App de inicio** (`Haze` por defecto, `Ground` o `Summit`), persistido en `localStorage["path.homeApp"]` y cookie `path.homeApp` para la redirección de `/` (ver [`spec/mobile-usability.md`](mobile-usability.md) R12).

## §4 Sección de Datos

- **R9:** El modal de Ajustes incluye una sección de **Datos** / **Data** (exportar/importar el JSON portable de todas las sub-apps) cuyo contrato completo vive en [`spec/data-portability.md`](data-portability.md) R8–R9 / T5; esta spec cubre únicamente el acceso al modal (R1–R3) y los selectores de idioma y tema (R4–R8).

## §5 Out of scope

- **X1:** No hay ruta dedicada `/settings`.
- **X2:** No hay i18n de URLs (las rutas `/haze`, `/ground`, `/summit` permanecen invariables).
- **X3:** No hay idiomas adicionales fuera de `{es, en}`.

## Tests

- **T1** (open-settings-modal): desde `/ground`, abrir `AppSwitcher` y pulsar `"Ajustes"` abre el diálogo modal sin cambiar la URL; `Esc` lo cierra.
- **T2** (switch-locale-runtime): en Ajustes, cambiar el idioma de `es` a `en` actualiza de inmediato las etiquetas visibles de la UI (p. ej. botones/cabeceras) sin recargar; al navegar a `/haze` y `/summit`, toda la UI aparece en inglés sin mezclar idiomas.
- **T3** (locale-persists-reload): con `en` seleccionado, recargar la página mantiene la UI en inglés.
- **T4** (settings-theme-sync): cambiar el tema a `dark` desde Ajustes aplica `html.dark` al instante y el botón de tema del header refleja el estado actualizado.
- **T5** (logo-in-settings-and-switcher): el trigger del `AppSwitcher` contiene una `<img src="/logo.png">` decorativa; al abrir Ajustes, el header del modal contiene una `<img src="/logo.png">` con `alt="Path"`.
