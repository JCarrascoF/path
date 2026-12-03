---
status: done
owner: TBD
---

# Path — Spec de previews de enlaces (link-previews)

> **Relación con [`docs/product/functional.md §2.11`](../functional.md#211-previews-de-enlaces) y [`docs/product/technical.md §10`](../technical.md#10-previews-de-enlaces):**
> contrato de aceptación para la previsualización visual, ligera y configurable de enlaces en los editores MDX de **Haze**, **Ground** y **Summit**.

Convenciones: `R#` = requisito, `X#` = no-requisito, `T#` = test de aceptación
(Playwright, 1:1 con `tests/e2e/43-link-previews.spec.ts`).

**E2E:** [`tests/e2e/43-link-previews.spec.ts`](../../../tests/e2e/43-link-previews.spec.ts)

## §1 Preferencia y configuración en Ajustes

- **R1:** [`SettingsModal`](../../../src/components/SettingsModal.tsx) expone un selector de **Previews de enlaces** / **Link previews** con tres modos:
  - `off` (**Desactivada** / **Off**): no realiza peticiones a `/api/link-preview` ni renderiza tarjetas de preview.
  - `compact` (**Compacta** / **Compact**, valor por defecto): muestra favicon (o icono de sub-app en enlaces internos), dominio (o sub-app/proyecto/columna) y título en una barra compacta de una línea.
  - `rich` (**Completa** / **Rich**): muestra además descripción corta (máx. 2 líneas) y miniatura (`og:image`) cuando estén disponibles.
  *(Verificado por T2, T3).*
- **R2:** La preferencia se persiste en `localStorage["path.linkPreviewMode"]`, se conserva tras recargar la página y su cambio en Ajustes actualiza al instante las previews visibles en el editor abierto sin recargar ni modificar el Markdown guardado. *(Verificado por T2, T3).*

## §2 Representación portable y comportamiento en editores

- **R3:** Al pegar una URL (`http://` o `https://`, o ruta interna `/ground?doc=...`, `/summit/card/...`) en los editores MDX de **Haze** (`HazeEditor`), **Ground** (`MarkdownEditor`) o **Summit** (`MarkdownEditor` en la descripción de `CardPanel`), el contenido guardado en `contentMdx` / `descriptionMdx` sigue siendo un enlace Markdown estándar (sin etiquetas JSX propietarias ni metadatos incrustados en el archivo). *(Verificado por T1, T4).*
- **R4:** Cuando un párrafo del editor contiene **únicamente un enlace** (tanto recién pegado como al abrir un documento/haze/card existente), se renderiza debajo una preview visual no editable acorde al modo configurado (`compact` o `rich`). Los enlaces incrustados dentro de párrafos con otro texto permanecen como enlaces de texto estándar sin tarjeta de preview. *(Verificado por T1, T4).*
- **R5:** Al hacer click en una preview de enlace externo se abre en una pestaña nueva (`target="_blank"`, `rel="noopener noreferrer"`). Al hacer click en una preview de enlace interno de Path se navega en la misma pestaña al documento de Ground o card de Summit correspondiente. *(Verificado por T1, T5).*

## §3 Resolución de metadatos, seguridad y degradado

- **R6:** `GET /api/link-preview?url=...` resuelve enlaces externos (`http:` / `https:`):
  - Valida el protocolo y bloquea hostnames locales e IPs privadas/reservadas (`localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, etc.) devolviendo HTTP `400` para prevenir SSRF.
  - Aplica un timeout corto (≤ 5 s), limita el tamaño de respuesta HTML leído y extrae `<title>`, `og:title`, `og:description`, `og:image` y favicon, devolviendo JSON `{ kind: "external", url, domain, title, description?, image?, favicon? }`.
  - Almacena resultados exitosos en una caché LRU en memoria del servidor (TTL 24 h) para evitar peticiones repetidas. *(Verificado por T1, T6).*
- **R7:** `GET /api/link-preview?url=...` resuelve enlaces internos de Path (`/ground?doc=<id>`, `/summit/card/<id>`, o URL absoluta del mismo origen):
  - Consulta directamente PostgreSQL (`Document` con su `Project`, o `Card` con su `Column`) sin realizar peticiones HTTP salientes ni cachear respuestas obsoletas.
  - Devuelve JSON `{ kind: "internal", subApp, url, title, context }` (p. ej. nombre del proyecto o de la columna) o `404` si la entidad no existe. *(Verificado por T5).*
- **R8:** Mientras se obtienen los metadatos se muestra un indicador de carga discreto (skeleton); si `/api/link-preview` falla, excede el timeout, devuelve error (`4xx`/`5xx`) o no aporta título útil, la preview se oculta silenciosamente dejando únicamente el enlace Markdown estándar, sin banners de error en el editor. *(Verificado por T6).*

## §4 Exclusiones (`X#`)

- **X1:** No se incrustan tarjetas o bloques `<LinkPreview />` en el Markdown/MDX persistido (la portabilidad Markdown es estricta).
- **X2:** No se renderizan previews en los comentarios de texto plano de Summit (`CardComments`) ni en las tarjetas resumen de Haze Overview (`HazeCard`).
- **X3:** No se renderizan previews para enlaces incrustados en mitad de párrafos con más texto ni popovers al pasar el ratón.
- **X4:** No se crea tabla de caché en PostgreSQL ni se incluyen metadatos de preview en `GET /api/export` / `POST /api/import`.
- **X5:** No se ejecutan navegadores headless ni JavaScript de terceros para páginas SPA que no expongan metadatos en HTML estático.

## §5 Tests de aceptación (`T#`)

- **T1** (`external-link-preview-ground`): en Ground, pegar una URL externa en una línea propia inserta un enlace Markdown estándar y muestra debajo la preview `compact` (dominio + título); hacer click abre en nueva pestaña; el `.mdx` guardado no contiene JSX de preview.
- **T2** (`configurable-detail-levels`): en Ajustes, cambiar el modo a `rich` muestra descripción e imagen de la preview sin recargar; cambiarlo a `off` oculta la preview al instante y evita nuevas llamadas a `/api/link-preview`; la preferencia persiste tras recargar.
- **T3** (`haze-and-summit-editors`): en Haze (`HazeEditor`) y en Summit (`CardPanel` descripción), pegar una URL suelta muestra la preview respetando el modo configurado, mientras que un enlace dentro de un párrafo con más texto no muestra tarjeta de preview.
- **T4** (`existing-doc-and-inline-exclusion`): al recargar un documento que ya contiene un enlace en línea propia y otro enlace dentro de una frase, solo el enlace independiente muestra preview.
- **T5** (`internal-path-deep-links`): pegar o tener `/ground?doc=<id>` o `/summit/card/<id>` muestra la preview interna con el título del documento/card y su proyecto/columna, y hacer click navega en la misma pestaña.
- **T6** (`ssrf-block-and-silent-fallback`): una URL apuntando a `http://127.0.0.1` o IP privada es rechazada por `/api/link-preview` (`400`), y cuando una URL externa falla o devuelve error, el editor oculta el skeleton silenciosamente manteniendo el enlace normal sin mensajes de error.
