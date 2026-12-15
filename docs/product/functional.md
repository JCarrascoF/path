# Path — Funcional Cross-App

**Objetivo:** Definir el *por qué* y el *qué* de la aplicación como unidad (no de una sub-app en particular): lo que es Path como producto, qué comportamientos transversales se esperan, y qué decisiones de producto pertenecen a toda la app a la vez.

**Alcance:** este documento es el paso 1 del [flujo de definición](../definition-flow.md) para decisiones **transversales**: la navegación entre sub-apps, la identidad visual global, la onboarding, el comportamiento de datos exportables, etc. No es la [visión](vision.md) — esa es el "por qué" narrativo por encima de todo.

## 1. Localización de decisiones transversales

La aplicación Path tiene tres sub-apps (Haze, Ground, Summit) pero también comportamientos que no pertenecen a ninguna de ellas. Este documento es el sitio canónico de ese tipo de decisiones. La regla de frontera:

1. **`docs/product/`** = decisiones **transversales** de la app: pertenecen a la app como unidad, no se enmarcan en una sub-app concreta. Ejemplos: tema/paleta, navegación entre sub-apps, despliegue, migración, identidad visual global, comportamiento de datos exportables.
2. **`docs/<sub-app>/`** = decisiones **internas** a esa sub-app: comportamiento propio, modelo de datos, API, flujos de usuario de esa sub-app. *Incluido* cómo consume mecanismos transversales — sin redefinirlos. La sub-app *apunta* (p. ej. "ver `docs/product/technical.md §Tema`") pero no re-define.
3. **Especificaciones de aceptación** para comportamientos transversales viven en `docs/product/spec/*.md`, no en `docs/<sub-app>/spec/` ni en `docs/spec/`.

> **Nota sobre la regla:** se decide por el **tipo** de decisión (transversal vs. interna), no por **cuántas** sub-apps toca. Un mecanismo puede tocar solo una sub-app en la práctica y aun así ser transversal (p. ej. el tema: Haze lo consumirá, pero la decisión "una paleta para toda la app" es de la app como unidad).

Las *convenciones de repo* (flujo de definición, registro de specs, etc.) siguen en la raíz: `docs/definition-flow.md`, `docs/PLAN.md`.

## 2. Comportamientos globales (esqueleto — se completa por specs)

### 2.1 Tema (light/dark)

**Estado:** `defined` — [`docs/ground/spec/theme.md`](../ground/spec/theme.md).

Decisión de producto: **una paleta light/dark compartida por toda la app** (Haze, Ground, Summit). El usuario puede elegir entre **Sistema** (sigue `prefers-color-scheme`), **Claro** u **Oscuro** desde el botón rápido del header o desde el modal de Ajustes; la preferencia se persiste en `localStorage`. La decisión técnica del *mechanism* (clase en `<html>` + variables CSS + `usePrefersDark`) vive en [`technical.md §Tema`](technical.md#3-tema).

### 2.2 Navegación entre sub-apps

**Estado:** `draft` — en definición: enlace profundo a un documento de Ground (§2.2, último párrafo).

Cada sub-app se sirve en su path propio: `/haze`, `/ground`, `/summit`. **No hay homepage**: el root `/` renderiza directamente la sub-app configurada como inicio en Ajustes (§2.6, por defecto `Haze`), sin redirección. La navegación entre sub-apps se hace por el menú desplegable de `AppSwitcher` en la posición superior-izquierda del header de cada sub-app y, en dispositivos táctiles, mediante **swipe horizontal sobre la topbar** en el orden `Haze ↔ Ground ↔ Summit` (deteniéndose en los extremos; ver [`docs/product/spec/mobile-usability.md`](spec/mobile-usability.md)). La URL directa sigue funcionando como mecanismo alternativo. No hay navbar global persistente, no hay "remember last sub-app", no hay icono de switch separado del menú. La decisión técnica del routing vive en [`docs/haze/technical.md §7`](../haze/technical.md#7-routing); la capa de aceptación (R#/X#/T#) vive en [`docs/product/spec/navigation.md`](spec/navigation.md).

**Enlace profundo a un documento de Ground:** llevar información de una sub-app a otra exige poder abrir el elemento concreto, no solo la sub-app. Ground acepta `?doc=<id>` en su URL, abre ese documento seleccionado (cambiando al proyecto al que pertenece) y mantiene la URL sincronizada con el documento abierto; un `id` ausente o inexistente deja Ground sin documento seleccionado, sin error. Summit acepta `/summit/card/<id>` y abre el tablero con esa card en su panel de detalle. Los dos enlaces abren en la misma pestaña y son los únicos enlaces profundos entre sub-apps del MVP: no hay parámetros para seleccionar hazes de Haze ni filtros de Summit.

**Paleta global de comandos (`⌘K` / `Ctrl+K`) y atajos numéricos directos (`1` / `2` / `3`):** la paleta está disponible en las tres sub-apps como acceso rápido por teclado para buscar documentos de Ground, hazes de Haze y cards de Summit, cambiar de sub-app y lanzar acciones rápidas (nuevo haze, nuevo documento, cambiar tema, abrir Ajustes). Adicionalmente, en cualquiera de las sub-apps, pulsar `1` (Haze), `2` (Ground) o `3` (Summit) sin modificadores y sin ningún campo o editor de texto activo (ni modal abierto) navega directamente a esa sub-app sin necesidad de abrir `⌘K`. No sustituyen al desplegable del header como mecanismo UI principal. Ver [`docs/product/spec/navigation.md`](spec/navigation.md).

> **Nota (dev):** en modo de desarrollo `next/navigation` renderiza la redirección del root como meta-refresh (HTTP 200); en build de producción produce un 307 a `/haze`. El destino es el mismo en ambos modos (T1 de `product/spec/navigation.md` admite ambos).

### 2.3 Onboarding

**Estado:** out of scope para el MVP. Single-user, self-hosted. El usuario ya sabe qué es Path.

### 2.4 Tags (pieza transversal)

**Estado:** `defined` — `Tag.color` se renderiza en Haze y Summit (`TagBadge`); el render del color en Ground queda pendiente (P4).

Los tags son **una entidad única compartida** por Haze, Ground y Summit: `Tag` con `name` único (`prisma/schema.prisma`), API en `src/app/api/tags/` (validación `validateTagName`, reutilización case-insensitive `findTagIgnoreCase`) y una tabla pivote por entidad (`HazeTag`, `DocumentTag`, y `CardTag` para Summit). La administración global del catálogo (renombrar, cambiar color, fusionar, borrar —individual y en lote— y revisar propuestas de limpieza) se realiza en la sección **Tags** del modal de Ajustes (`TagManagerPanel` embebido en `SettingsModal`) accesible desde el botón de Ajustes junto a `AppSwitcher` y desde `⌘K` según [`spec/tag-management.md`](spec/tag-management.md). Ninguna sub-app define un modelo de tag propio.

Decisión de producto: **`Tag.color` opcional** sobre una paleta predefinida (~8 colores), elegido al crear el tag. El color es una propiedad **del tag**, no de cada uso: si un tag se ve de una forma en Summit y de otra en Ground, es una inconsistencia temporal aceptada mientras P4 no se cierre.

### 2.5 Sistema de diseño y coherencia UI/UX

**Estado:** `done` — [`spec/design-system.md`](spec/design-system.md).

Decisión de producto: **un único sistema visual y de interacción** compartido por Haze, Ground y Summit.

- **Paleta monocroma neutra:** escala neutra pura única en light y dark, con acción primaria monocroma invertida; el color se reserva para enlaces, foco y estados semánticos (error, aviso, éxito, prioridades).
- **Geometría e iconografía:** header superior unificado (`44px` / `h-11`) en las tres sub-apps, radios y elevaciones consistentes según el tipo de superficie, e iconografía SVG uniforme (`lucide-react`) sin glifos de texto ni emojis en controles.
- **Interacción y accesibilidad:** foco visible por teclado (`focus-visible`), cierre uniforme con `Esc` y click fuera en popovers/diálogos, diálogos propios de la app (sin `window.prompt`), confirmación en acciones destructivas (incluido borrado de vistas guardadas en Summit) y feedback de error visible en las tres sub-apps.

### 2.6 Ajustes e idioma (`ES` / `EN`)

**Estado:** `done` — [`spec/settings-i18n.md`](spec/settings-i18n.md).

Modal global de Ajustes accesible desde un botón de ajustes dedicado en la topbar (junto a `AppSwitcher`, cuyo menú queda solo para cambiar de sub-app) y desde `⌘K` / `Ctrl+K`, organizado en cinco secciones navegables (**General**, **Summit**, **IA**, **Tags** y **Datos**). Centraliza las preferencias de usuario: **idioma de interfaz** (`es` por defecto o `en`, manteniendo los nombres propios *Haze*, *Ground* y *Summit*), **tema** (`system` / `light` / `dark`), tamaño de fuente del editor, **previews de enlaces** (`off` / `compact` / `rich`, por defecto `compact`, ver §2.11) y **app de inicio** (`Haze` por defecto, `Ground` o `Summit` para la redirección de `/` y apertura de PWA). **Luminancia de tags** (`path.tagLuminanceCap`, 20–100 %, por defecto 70 %; atenúa la saturación de los colores de tags en la UI). La sección **Summit** elige qué metadatos se muestran en las cards del tablero (tags, prioridad, fecha límite, comentarios, adjuntos y documento de origen, persistido en `path.summitCardDisplay`; ver [`docs/summit/spec/board.md`](../summit/spec/board.md) R20). La sección **IA** (`path_ia`) configura el auto-etiquetado local (toggles de activación de Jev/LLM, endpoints, modelos y umbrales de los sidecars, con persistencia en BD y restablecimiento a `.env`; ver [`docs/haze/spec/auto-tagging.md`](../haze/spec/auto-tagging.md)). El header del modal muestra además la versión actual de la app y permite comprobar/aplicar actualizaciones frente al servidor.

### 2.7 Portabilidad de datos (export / import)

**Estado:** `done` — [`spec/data-portability.md`](spec/data-portability.md) (ampliado por [`spec/attachments.md`](spec/attachments.md) para incluir binarios en `.zip`).

Decisión de producto: **exportación e importación lógica y portable de todo el contenido de las tres sub-apps** (Haze, Ground, Summit, Tags compartidos y adjuntos) en un paquete autocontenido versionado, independiente del contenedor Docker y de la versión exacta de Postgres.

- **Canales:** disponible en la UI dentro del modal de Ajustes (`SettingsModal`) y por CLI con el mismo formato y semántica.
- **Import en modo merge:** al importar sobre una base de datos que ya contiene datos, añade las entidades nuevas y resuelve colisiones de forma determinista sin borrar ni sobrescribir el contenido existente.
- **Relación con §5 de `technical.md` (`app-migration.md`):** la migración de infraestructura (imagen Docker + `pg_dump`) sigue cubriendo el traslado completo de servidor offline; esta capacidad cubre la portabilidad de los datos de usuario entre iteraciones y reinicios.

### 2.8 Servidor MCP embebido (acceso externo para modelos)

**Estado:** `done` — [`spec/mcp-server.md`](spec/mcp-server.md).

Decisión de producto: **la app expone un servidor MCP embebido y autocontenido** para que clientes y modelos externos configurados por el usuario interactúen con su instancia self-hosted de Path sin exponer operaciones destructivas.

- **Alcance por sub-app:**
  - **Ground:** lectura de proyectos/árbol/documentos y escritura controlada (crear proyectos y documentos, actualizar documentos preservando por defecto los bloques `<Task>` embebidos).
  - **Summit:** lectura de tablero, cards y comentarios; creación y actualización de cards (incluyendo movimiento de columna, prioridad, fechas y tags) y creación de comentarios.
  - **Haze:** lectura (listado y detalle de hazes para facilitar triaje hacia Ground/Summit) y curación de tags (reemplazo completo del conjunto de tags del haze vía `set_haze_tags`, con tags creados case-insensitive y vinculados como `manual`); sin creación, edición de contenido ni borrado desde el modelo.
- **Seguridad y borrados:** deshabilitado por defecto si no se configura un token en el entorno; sin herramientas de borrado, archivado masivo ni importación de BD.

### 2.9 Adjuntos (imágenes y archivos)

**Estado:** `in-progress` — [`spec/attachments.md`](spec/attachments.md).

Decisión de producto: **capacidad transversal para adjuntar imágenes y archivos completos** en **Haze**, **Ground** y **Summit** mediante un modelo híbrido:

- **Inline en el editor MDX:** pegar o arrastrar imágenes (y enlaces a archivos) directamente en el contenido Markdown (`contentMdx` / `descriptionMdx`), de modo que las referencias sobreviven al convertir un Haze en Document.
- **Bandeja de adjuntos en la entidad:** lista dedicada en Haze, Document y Card para ver, descargar o eliminar cualquier archivo adjunto, con indicador compacto en `HazeCard` y en las tarjetas de Summit.
- **Límites y seguridad:** cualquier tipo MIME permitido con límite configurable (default 25 MB) y descarga forzada (`Content-Disposition: attachment`) para tipos potencialmente ejecutables (`svg`, `html`, etc.).
- **Portabilidad:** incluidos en el export/import como paquete `.zip` (`data.json` + carpeta de binarios).

### 2.10 Usabilidad móvil y PWA

**Estado:** `done` — [`spec/mobile-usability.md`](spec/mobile-usability.md).

Decisión de producto: **Path es usable en móvil como web responsive y PWA instalable online**.

- **Responsive móvil (`< 768 px`):** todas las vistas operan con viewport dinámico (`100dvh`) y sin scroll horizontal de documento; en Ground el sidebar actúa como drawer superpuesto cerrado por defecto (con acceso visible a `AppSwitcher` en la topbar y botones `⋮` en el árbol); en Haze Capture la captura se adapta al teclado y ofrece salida explícita a Overview (con FAB `+` en Overview); en Summit el tablero ofrece tabs + `scroll-snap`, filtros colapsables y selector rápido «Mover a columna…».
- **Acceso rápido en móvil:** botón visible en la topbar para abrir `CommandPalette` sin depender de teclado físico.
- **PWA online:** manifest instalable (`start_url: "/"`, `display: "standalone"`), iconos, Service Worker mínimo *network-first* sin modo offline ni cola de mutaciones, y detección no bloqueante de nueva versión del servidor al recuperar foco para permitir recargar la app instalada con un toque.
- **Swipe en topbar:** gesto táctil horizontal sobre `<header>` para alternar entre `Haze ↔ Ground ↔ Summit` deteniéndose en los extremos (sin barra de navegación inferior fija).

### 2.11 Previews de enlaces

**Estado:** `done` — [`spec/link-previews.md`](spec/link-previews.md).

Decisión de producto: **previews visuales ligeras y configurables para enlaces sueltos** en los editores MDX de **Haze**, **Ground** y **Summit** (descripción de card), sin alterar el Markdown portable subyacente.

- **Representación:** los enlaces se guardan como Markdown estándar (sin etiquetas JSX propietarias). Cualquier párrafo que contenga únicamente un enlace muestra debajo una tarjeta/barra ligera de preview obtenida dinámicamente; los enlaces dentro de prosa permanecen como texto enlazado normal.
- **Niveles configurables:** el modal de Ajustes (`SettingsModal`) permite elegir entre **Desactivada** (`off`), **Compacta** (`compact`, por defecto: favicon + dominio + título) y **Completa** (`rich`: añade descripción corta y miniatura `og:image` si existen). Cambiar el ajuste actualiza al instante las previews visibles sin tocar los documentos.
- **Alcance de enlaces:** soporta URLs externas `http://`/`https://` (con degradado silencioso si fallan o se bloquean) y enlaces profundos internos de Path (`/ground?doc=<id>`, `/summit/card/<id>`) resueltos directamente desde la BD local. Los comentarios de texto plano en Summit y las cards de Haze Overview no muestran previews.

## 3. Decisiones pendientes

| # | Decisión | Estado |
|---|---|---|
| P1 | El toggle manual de tema (sobreponer a `prefers-color-scheme`) | ya definido — ver §2.1 y `docs/ground/spec/theme.md` |
| P2 | Mecanismo de navegación entre sub-apps (URL vs. UI) | ya definido — ver §2.2: cada sub-app en su path propio, root redirige a `/haze`, navegación UI por menú desplegable en el nombre de la app (único mecanismo UI) + URL directa |
| P3 | Comportamiento de datos exportables (qué se incluye en un export) | ya definido — ver `technical.md §5` |
| P4 | Render de `Tag.color` en Ground (hoy Haze y Summit lo pintan) | pendiente de definir |
| P5 | Alternativa por teclado al drag-and-drop de Summit | pendiente de definir |

## 4. Out of scope (decisión global)

- Colaboración multiusuario.
- IA / LLM para resumir o estructurar documentos en Ground y en el flujo Haze→Ground (el auto-etiquetado local opt-in en Haze se define en [`docs/haze/spec/auto-tagging.md`](../haze/spec/auto-tagging.md)).
- Modo multi-skin / personalización de paleta.
