---
status: done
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

- **R1:** Junto a [`AppSwitcher`](../../../src/components/AppSwitcher.tsx) en la barra superior se muestra un botón directo con icono de ajustes (`aria-label` `"Ajustes de Path"` / `"Path Settings"`) que abre el modal de Ajustes; el menú desplegable de `AppSwitcher` queda dedicado únicamente a cambiar de sub-app.
- **R2:** La paleta global `⌘K` / `Ctrl+K` también incluye una acción para abrir el modal de Ajustes.
- **R3:** Al abrir Ajustes, se muestra un diálogo modal amplio (`role="dialog"`, `aria-modal="true"`) sobre la vista actual sin navegar ni desmontar el estado de la sub-app, organizado en **5 secciones** navegables desde una barra lateral (pestañas horizontales en móvil `< 640px`): **General** (idioma, tema, app de inicio, tamaño de fuente y previews de enlaces), **Summit** (metadatos visibles en las cards del tablero, `path.summitCardDisplay`, ver [`summit/spec/board.md`](../../summit/spec/board.md) R20), **IA** (`path_ia`), **Tags** (luminancia de pills y gestión global de tags) y **Datos** (exportación e importación). `Esc`, el botón de cierre o click en el backdrop lo cierran.
- **R13 (Convención de bloques y subsecciones en Ajustes):** Dentro de cada sección del modal de Ajustes, los parámetros se agrupan por dominio en bloques visuales coherentes (`rounded-lg border border-subtle bg-surface-subtle/40`). Cada bloque **debe** incluir un título breve y una descripción de una línea que dé contexto a sus controles; no se mezclan ajustes de dominios distintos en un mismo bloque (p. ej. automatización/logs separados de Hugging Face y modelos locales). Los ajustes opcionales respaldados por booleano + umbral numérico usan un checkbox explícito en lugar de valores mágicos (`0 = desactivado`). Cuando un ajuste nuevo sea configurable tanto por `.env` como por UI y esté definido en `.env`, el control se renderiza bloqueado (`disabled`) con la etiqueta «Definido en .env» / «Set via .env» y documentado en `.env.example`.
- **R10:** El header del modal de Ajustes muestra el logo de Path a la izquierda del título. El trigger del `AppSwitcher` muestra el logo (28 px) a la izquierda de la etiqueta de la sub-app actual. El logo es decorativo en el trigger (`alt=""`) y se etiqueta `alt="Path"` en el modal. El asset vive en `public/logo.png`.
- **R12:** Debajo del título en el header del modal de Ajustes se muestra la versión del cliente (`v<version>`, leída de `package.json`) junto al estado respecto al servidor (`GET /api/health` con `Cache-Control: no-store`):
  - Al abrir el modal y mediante un botón manual de «Comprobar actualización» / «Check for updates», consulta `GET /api/health`.
  - Si la versión del servidor coincide con la del cliente, muestra el estado «Actualizada» / «Up to date».
  - Si la versión del servidor difiere, muestra «Nueva versión (vX.Y.Z)» / «New version (vX.Y.Z)» y una acción «Actualizar» / «Reload» que limpia `window.caches`, ejecuta `registration.update()` si hay Service Worker registrado y recarga la página (`window.location.reload()`).
  - Si la consulta falla (error de red o respuesta no-OK), muestra un estado discreto de error («No se pudo comprobar» / «Check failed») sin bloquear el resto del modal.

## §2 Selector de idioma (`es` / `en`) y cobertura de UI

- **R4:** Los idiomas soportados son **Español** (`es`, default inicial) e **Inglés** (`en`).
- **R5:** El selector de idioma en Ajustes cambia todos los textos visibles de la interfaz (headers, botones, etiquetas, placeholders, mensajes de estado/error, diálogos de confirmación, filtros y menús) en Haze, Ground y Summit **sin recargar la página**.
- **R6:** Los nombres propios de las sub-apps (**Haze**, **Ground**, **Summit**) y el contenido de usuario (títulos, Markdown/MDX, nombres de proyectos/columnas/tags/vistas) no se traducen.
- **R7:** La preferencia de idioma se persiste en `localStorage["path.locale"]` y se conserva tras recargar la página.

## §3 Selector de tema y tamaño de fuente en Ajustes

- **R8:** El modal de Ajustes expone el selector de tema (`Sistema` / `Claro` / `Oscuro` o `System` / `Light` / `Dark`), sincronizado bidireccionalmente con la paleta `⌘K`/`Ctrl+K` y con `localStorage["path.theme"]` (ver [`docs/ground/spec/theme.md`](../../ground/spec/theme.md) R10–R12), y el control de tamaño de fuente del editor (12–24 px, −/+), que actúa sobre `localStorage["path.editorFontSize"]` (ver `theme.md` §5).
- **R11:** El modal de Ajustes expone el selector de **App de inicio** (`Haze` por defecto, `Ground` o `Summit`), persistido en `localStorage["path.homeApp"]` y cookie `path.homeApp` para la redirección de `/` (ver [`spec/mobile-usability.md`](mobile-usability.md) R12).

## §4 Sección de Datos

- **R9:** La sección **Datos** / **Data** del modal de Ajustes permite exportar e importar el backup `.zip`/`.json` portable de todas las sub-apps cuyo contrato completo vive en [`spec/data-portability.md`](data-portability.md) R8–R9 / T5; esta spec cubre el acceso al modal y la navegación entre secciones (R1–R3) y los selectores de idioma y tema (R4–R8).

## §5 Out of scope

- **X1:** No hay ruta dedicada `/settings`.
- **X2:** No hay i18n de URLs (las rutas `/haze`, `/ground`, `/summit` permanecen invariables).
- **X3:** No hay idiomas adicionales fuera de `{es, en}`.
- **X4:** No se muestra hash de commit ni enlace a repositorio externo en el modal (la instancia es self-hosted y `package.json` es la única fuente de versión).

## Tests

- **T1** (open-settings-modal): desde `/ground`, pulsar el botón de ajustes junto a `AppSwitcher` abre el diálogo modal sin cambiar la URL; `Esc` lo cierra.
- **T2** (switch-locale-runtime): en Ajustes, cambiar el idioma de `es` a `en` actualiza de inmediato las etiquetas visibles de la UI (p. ej. botones/cabeceras) sin recargar; al navegar a `/haze` y `/summit`, toda la UI aparece en inglés sin mezclar idiomas.
- **T3** (locale-persists-reload): con `en` seleccionado, recargar la página mantiene la UI en inglés.
- **T4** (settings-theme-sync): cambiar el tema a `dark` desde Ajustes aplica `html.dark` al instante y no hay botón de tema en el header.
- **T5** (logo-in-settings-and-switcher): el trigger del `AppSwitcher` contiene una `<img src="/logo.png">` decorativa; al abrir Ajustes, el header del modal contiene una `<img src="/logo.png">` con `alt="Path"`.
- **T6** (version-and-update-check): al abrir Ajustes desde `/ground`, el header muestra `v<package.json.version>` bajo el título y el estado «Actualizada» cuando `GET /api/health` devuelve la misma versión; al simular una versión distinta en `/api/health` y pulsar «Comprobar actualización», muestra la nueva versión y el botón «Actualizar».
- **T7** (version-check-error): al simular una respuesta no-OK de `GET /api/health` y pulsar «Comprobar actualización», el header muestra el estado discreto de error («No se pudo comprobar» / «Check failed») y el modal sigue usable.
- **T8** (general-max-attachment-mb-ui): en Ajustes → General, editar «Tamaño máximo de adjuntos (MB)» y salir del campo persiste el valor (`GET /api/auto-tag/config` refleja `maxAttachmentMb`) y se refleja tras recargar el modal.
- **T9** (general-max-attachment-mb-env-locked): con `MAX_ATTACHMENT_SIZE_MB=40` definido en `.env`, el control de Ajustes → General muestra el valor `40`, se renderiza `disabled` con la etiqueta «Definido en .env» / «Set via .env» y no se puede editar.
