# Path — Ideas futuras

Registro de ideas **no comprometidas**: no son specs, no tienen próximo paso ni se planifican. Si una idea se acepta, sale de aquí y se registra en la sección *Pendiente de especificar* de [`PLAN.md`](PLAN.md); si no, se queda aquí para revisarla en el momento adecuado.

## Editor & keybindings

- **Atajo para el toggle de ghost preview** (`mdx-editor.md` X4): cuando se defina el mapa de keybindings global, asignar una tecla (candidate: `Alt+P`).

## Árbol de documentos (DnD)

- **Cambiar el proyecto activo durante un drag** (`doc-tree.md` X10): mantener un documento arrastrado sobre el nombre de otro proyecto durante un breve intervalo cambia el proyecto seleccionado y revela su árbol para continuar el drag y soltar el documento en una posición concreta. Actualmente, soltar sobre el nombre del proyecto mueve el documento a su raíz; para anidarlo hay que seleccionar el proyecto y hacer un segundo drag. Esta mejora requiere mantener el drag vivo mientras cambia el árbol montado del proyecto activo; evaluar una arquitectura DnD común a nivel de página y los riesgos de UX antes de definirla como spec.

## Multi-selección

- **Multi-drag** (`doc-tree.md` X8): selección de múltiples docs con Shift/Ctrl, ghost multi, reindexación batch. Fuera de scope MVP; requiere rediseño de la lógica de `sortOrder` y del endpoint `PATCH /api/docs/:id/move`.

## Almacenamiento de contenido

- **Docs en el filesystem, BD como índice:** hoy `Document.contentMdx` vive en una columna `text` de Postgres. Alternativa: guardar el contenido MDX en `data/docs/<project-id>/<doc-id>.mdx` y la BD solo metadatos (title, sortOrder, parentId, timestamps). La app lee/ escribe archivos; la BD indexa. Beneficios: portabilidad por `cp -r`/`rsync`, edición externa sin tocar la app, backup de contenido separado de la BD, robustez si la BD se corrompe. Coste: doble fuente de verdad (archivos + BD), necesidad de sincronizar en cada write, index de búsqueda full-text a construir aparte. Implicación directa para `app-migration`: el flujo de migración se simplifica a copiar el tree de docs + dump ligero de la BD (estructura). Requiere revisión de `prisma/schema.prisma`, `src/server/actions/docs.ts` (todo read/write de contenido), y `tests/e2e/` (fixture de BD con docs).

## Migración de app

### Variante offline de migración

La implementación actual permite mover el sistema completo (app + contenido) entre máquinas sin acceso a un registry remoto. Esta variante offline es un mecanismo concreto del flujo general de export/import, no define su alcance obligatorio. Se conserva aquí el diseño y sus decisiones de transporte para revisarlos e iterar más adelante; la spec de aceptación vigente está en `docs/product/spec/app-migration.md`.

**Relación con `release-pipeline.md`:** el pipeline cubre el camino estándar con internet (tag → CI → GHCR → `docker compose up -d --force-recreate app` con `IMAGE_TAG`). La implementación actual cubre el caso sin acceso a registry en destino (export local → transporte manual → import). Ambos caminos comparten el nombre de imagen (`ghcr.io/<user>/path:<version>`), el `IMAGE_TAG` de los compose files y el mecanismo de migración de schema (`prisma migrate deploy` en el entrypoint).

#### Modelo del paquete actual

El sistema se exporta como unidad autocontenida: imagen de la app, contenido de la BD y metadatos de integridad.

| Componente | Origen | Formato |
|---|---|---|
| Imagen de la app | `docker save ghcr.io/<user>/path:<version>` | `app-<version>.tar` (~100–300 MB) |
| Contenido | `pg_dump -Fc` del entorno fuente | `ground.dump` (proporcional al contenido) |
| Integridad | generado por el export | `manifest.json` (KB) |

Todo el contenido vive en Postgres —no hay uploads ni volumen de contenido aparte (X4 de la spec)—, por lo que el dump cubre la migración completa.

##### `manifest.json` actual

```json
{
  "version": "0.1.1",
  "date": "2026-11-08T15:27:31Z",
  "sha256_dump": "2e4e83cf62e5...",
  "image_id": "sha256:248f8d55559c...",
  "compose_file": "docker-compose.prod.yml"
}
```

- `sha256_dump`: SHA-256 de `ground.dump`; el import verifica este hash antes de tocar nada.
- `image_id`: `docker image inspect` de la imagen, para verificar que `docker load` trae la imagen correcta.
- `compose_file`: compose file usado por el entorno fuente (referencia).
- `version`: semver de la app.
- `date`: timestamp ISO 8601 UTC del export.

##### Estructura del directorio actual

```text
data/exports/
  ground-<version>/
    app-<version>.tar
    ground.dump
    manifest.json
  ground-<version>.tar.gz   ← único artefacto para transporte (scp/rsync/USB)
```

#### Export actual (`scripts/export-app.sh`)

Entorno fuente por defecto `prod`. La BD debe estar corriendo; si no, el export falla con mensaje claro.

1. Verificar que la BD del entorno indicado está corriendo.
2. `docker build` local (si la imagen no existe), con tag `ghcr.io/<user>/path:<version>` y sin push.
3. `docker save` → `app-<version>.tar`.
4. `pg_dump -U ground -Fc ground` → `ground.dump`.
5. Generar `manifest.json` (SHA-256 del dump, `image_id`, `version`, `date`, `compose_file`).
6. Empaquetar en `data/exports/ground-<version>.tar.gz`. Imprimir tamaño + SHA-256.

Re-ejecutar con la misma versión sobrescribe el paquete anterior. El export no modifica el entorno fuente (no toca la BD ni detiene contenedores).

#### Import actual (`scripts/import-app.sh`)

Entorno destino `--env=prod|test` (por defecto `test`). La BD destino debe estar vacía o requerir `--force`.

1. Verificar `manifest.json` (SHA-256 del dump; si no coincide, abortar antes de tocar nada).
2. `docker load` de la imagen de la app y verificar que es accesible.
3. `docker compose up -d db` y esperar healthcheck (máx. 30s).
4. Comprobar si la BD destino tiene datos: continuar si está vacía; con datos, abortar sin `--force` y avisar si se usa `--force`.
5. `pg_restore -c --if-exists` para restaurar el dump.
6. `docker compose up -d app` (el entrypoint ejecuta `prisma migrate deploy`).
7. Health-check `curl` hasta HTTP 200 (máx. 60s).

Repetir la importación restaura el snapshot mediante `pg_restore -c --if-exists`, pero requiere `--force` explícito si el destino ya contiene datos. La protección R8 hace que el import avise antes de sobrescribir datos existentes.

#### Detalles vigentes y aspectos para iterar

- **Vigente — imagen local sin registry:** el `Dockerfile` etiqueta localmente la imagen como `ghcr.io/<user>/path:<version>` sin push, de forma que el nombre de imagen coincide con el camino online y `docker load`.
- **Vigente — dump custom (`-Fc`):** ofrece consistencia transaccional y restore con `pg_restore`; `backup.sh` (SQL+gzip) no se modifica porque backup y migración son flujos distintos.
- Transporte manual por `scp`, `rsync` o USB. La implementación actual no cifra el paquete y no ofrece CDN ni transferencia automática; estas limitaciones son específicas de la variante offline, no decisiones generales de producto.
- `docker compose up -d --force-recreate app` con `IMAGE_TAG` sigue siendo el camino estándar de despliegue con internet. El flujo offline de migración no lo sustituye ni se ejecuta simultáneamente con él.

Para futuras iteraciones, revisar los supuestos y decisiones de esta variante, incluyendo el formato del paquete, la seguridad del transporte y su relación con el pipeline de release.

## Export PDF

- **Export PDF** (`functional.md` out of scope): hoy solo copy-paste. Revisar si `marked` + `@react-pdf/renderer` o `html2pdf` encajan con la visión "Markdown puro" o si es mejor exportar a HTML imprimible.

## Modelos decisores (System-1 / Jev) en otros flujos

Si el cliente System-1 local de [`haze/spec/auto-tagging.md`](haze/spec/auto-tagging.md) demuestra buena precisión y latencia, valorar extender el mismo adaptador desacoplado (`choice` / `noul` / `score`) a otros puntos de Path:

- **Haze → Ground (`ProjectPicker`):** preseleccionar o destacar el proyecto de Ground más probable al hacer *Add to Ground project*.
- **Haze (triaje y escritorios):** detectar hazes redundantes o complementarios para sugerir **Merge**, y asignar un haze nuevo al escritorio (`HazeDesk`) más afín por contenido cuando aún no tiene tags.
- **Summit (triage de cards):** sugerir `priority` (`low` / `medium` / `high`) o columna inicial al crear una card desde Ground o desde el tablero.

## Ground — UX y foco

- **Enter en el título enfoca el editor del documento:** hoy `Enter`/`Escape` en el input de título solo hace `blur()` (`src/app/ground/page.tsx`). La idea es que `Enter` pase el foco directamente al editor MDX del documento para seguir escribiendo.
- **Pin de proyectos y documentos de acceso rápido:** pinear proyectos o documentos para acceso rápido (área destacada en el árbol o en `⌘K`).
- **Compartir real de documento:** hoy el único share es `copyDocLink` (copia la URL `/ground?doc=<id>`). Valorar `navigator.share()` con fallback a copiar link; antes falta definir qué se espera del botón actual.
- **Mover el estado de guardado bajo el título:** la línea de estado (idle/dirty/saving/saved/error) vive en el header junto a copy-link; moverla bajo el título del documento es cambio de posición CSS sin lógica.

## Haze — visual y triaje

- **Stacks de hazes / hazes linkados:** agrupar visualmente varios hazes "apilados" en Overview y, al hacer click, rotar el detalle entre cada uno. Distinto del movimiento libre de papeles (`haze/spec/desks.md` R11): aquí el stack sería una entidad de navegación.
- **"Bomba" de dispersión de hazes:** acción puntual que separa los hazes del centro hacia los bordes del lienzo para buscar claridad; combinable con stacks.

## Summit — detalle y móvil

- **Swipe e interacción con el detalle de card:** cerrar `CardPanel` con swipe o navegar entre cards con gestos; hoy no hay swipe en el panel (el patrón existe en `useTopbarSwipe.ts`). Falta definir si el swipe cierra, navega o ambas, y qué significa "repasar secciones" del detalle. Enmarca: `product/spec/mobile-usability.md`.

## Enlaces y contenido

- **Preview de direcciones / link a Maps:** reconocer direcciones o enlaces explícitos de Google/Apple Maps y ofrecer preview o link a Maps. Regex libre sobre texto tiene falsos positivos; valorar primero enriquecer enlaces explícitos (`product/spec/link-previews.md`) o una sintaxis/slash command explícito.
- **Icono por documento (emoji o imagen subida):** estilo Notion — selector de emoji o subida de imagen en la cabecera del documento, render en árbol, breadcrumb, `<Subdocs />` y `⌘K`, e inclusión en export/import. Implica modelo `Document` en Prisma.

## Navegación y PWA

- **Navegación móvil inferior + swipe vertical entre subapps:** mover el AppSwitcher abajo a la izquierda y cambiar Haze/Ground/Summit con swipe vertical; resolver conflictos con scroll de listas/editores, FAB y teclado.
- **Shortcuts long-press en la PWA (Android):** añadir shortcuts al manifest (`src/app/manifest.ts`) para abrir directamente una subapp desde el icono de la app; iOS/Safari no lo soporta, por lo que el comportamiento es desigual entre plataformas.

## Casos de uso

- **Listas ligeras (compra, etc.):** usar Path para listas cotidianas; evaluar si el formato Haze/Summit basta o hace falta un modo de lista simple.
