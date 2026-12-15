# Path — Técnico Cross-App

**Objetivo:** Definir el *cómo* de la aplicación como unidad: decisiones técnicas **transversales** a la app (tema, estructura de rutas, datos compartidos, despliegue, migración).

**Alcance:** este documento es el paso 2 del [flujo de definición](../definition-flow.md) para decisiones **transversales**. Las decisiones internas a una sub-app viven en `docs/<sub-app>/technical.md` y no se repiten aquí.

## 1. Localización de decisiones transversales

Regla de frontera (idéntica a la de [`functional.md §1`](functional.md#1-localización-de-decisiones-transversales)): `docs/product/` para decisiones transversales de la app; `docs/<sub-app>/` para decisiones internas.

Las *convenciones de repo* (flujo de definición, registro de specs, etc.) siguen en la raíz: `docs/definition-flow.md`, `docs/PLAN.md`.

## 2. Stack y estructura global

- **Framework:** Next.js (App Router) + React + TypeScript.
- **Styling:** Tailwind CSS, `darkMode: "class"` (ver §3).
- **DB:** PostgreSQL vía Prisma. El schema vive en `prisma/schema.prisma` y es compartido por todas las sub-apps (los modelos `Project` / `Document` de Ground están hoy ahí; Haze y Summit añadirán los suyos en el mismo archivo).
- **Tests E2E:** Playwright en `tests/e2e/NN-*.spec.ts`, 1:1 con specs `T#`.
- **Configuración y variables de entorno:** la configuración que lee el proceso de la app usa el prefijo `PATH_`; las variables de orquestación/infraestructura, del sidecar `ai` e identificadores de recursos externos van sin prefijo. El contrato vigente y sus excepciones están en [`spec/env-config.md`](spec/env-config.md).

## 3. Tema

**Reparto (sin duplicación):**

- **Ground — señal y paleta:** `darkMode: "class"` en `tailwind.config.ts`; la clase `.dark`/`.light` se aplica en `<html>` por `usePrefersDark()` en `src/app/providers.tsx`; los tokens de color son variables CSS en `src/app/globals.css` (`:root` y `:root.dark`). Canon en [`ground/spec/theme.md`](../ground/spec/theme.md).
- **Product — bootstrap antes del primer pintado:** evitar el flash de tema incorrecto en la primera carga es una decisión transversal, no de Ground. Canon pendiente de la spec transversal `spec/theme-initial-render.md`; hasta que exista, el reparto queda fijado aquí y el pendiente consta en la sección *Pendiente de especificar* de [`docs/PLAN.md`](../PLAN.md).
- **Product — Design System y primitivas UI:** tokens semánticos CSS en `src/app/globals.css` (`:root` y `:root.dark`, incluidos `--interactive*` y `--motion-*`) expuestos en `tailwind.config.ts`, primitivas compartidas en `src/components/ui/`, estándar transversal de DnD en `src/lib/dnd.ts` e iconografía mediante `lucide-react`. Canon en [`spec/design-system.md`](spec/design-system.md).

## 4. Release & Deployment

Aplica a todo el repo (Ground hoy; Haze y Summit cuando lleguen). Es cross-sub-app: no vive en `docs/ground/` porque no le pertenece a una sub-app. La aceptación (`R#`/`X#`/`T#`) está en [`spec/release-pipeline.md`](spec/release-pipeline.md).

### 4.1 Modelo de versiones

#### 4.1.1 Fuente de verdad

| Artefacto | Origen | Regla |
|---|---|---|
| Versión semver | `package.json.version` | Actualizada solo en ramas `chore/release-vX.Y.Z` con `npm version --no-git-tag-version` |
| Tag git | `vX.Y.Z` | Inmutable. Creado en `main` por `auto-tag` (CI) tras mergear la PR de release. Nunca se borra ni se mueve |
| Imagen Docker | `ghcr.io/<user>/path:vX.Y.Z` | Se construye desde el tag, en CI. Imagen inmutable |
| `latest` | `ghcr.io/<user>/path:latest` | Se re-etiqueta en cada release **estable**. Apunta al último release estable |
| Prerelease | Tag de app con sufijo `vX.Y.Z-<suffix>` (p. ej. `v0.2.0-beta.0`) | Inmutable. No mueve `latest` |

**Relación 1:1:** tag git `vX.Y.Z` ⇔ image `:vX.Y.Z` ⇔ release en GitHub. Sin excepciones. No hay versión ni tag de sub-app: la app se versiona como una unidad única.

#### 4.1.2 Ciclo de vida de una release

```
main (dev) → rama chore/release-vX.Y.Z
  │  npm version <major|minor|patch> --no-git-tag-version
  │  → commit "chore(version): bump to vX.Y.Z" → PR a main
  ▼
Merge a main → CI (main.yml)
  │  quality (tsc + lint) → auto-tag (crea y pushea tag vX.Y.Z en main)
  ▼
CI (release.yml, vía workflow_call o push tags v*)
  │  docker build → smoke del runtime (scripts/smoke.sh) → push ghcr.io:latest + ghcr.io:vX.Y.Z
  │  → crea el GitHub Release del tag (notes autogeneradas, prerelease si el tag contiene `-`)
  │  (si el smoke falla, la imagen no se pushea ni se crea el release)
  ▼
Despliegue manual: IMAGE_TAG=vX.Y.Z docker compose -f docker-compose.<env>.yml up -d --force-recreate app
  │  docker compose pull → prisma migrate deploy (entrypoint) → up
  ▼
Entorno con la versión exacta vX.Y.Z deployada
```

#### 4.1.3 Reglas de versionado

- `patch` → fix de bug sin cambio de API/UX observable.
- `minor` → feature nueva, cambio de comportamiento observable.
- `major` → breaking change (schema migration destructiva, cambio de API).
- **Prerelease:** una release de prueba se marca con sufijo (`v0.2.0-beta.0`). Las prereleases son inmutables y no mueven `latest`.
- No se versiona por rama de feature/fix. `main` = "próxima release en desarrollo".

### 4.2 Scripts locales

#### 4.2.1 Bump de versión (sin script custom)

- Se ejecuta manualmente o por agente en la rama `chore/release-vX.Y.Z` creada desde `main`:
  1. `npm version <major|minor|patch> --no-git-tag-version` → actualiza `package.json` + `package-lock.json`.
  2. `npx tsc --noEmit && npm run lint`.
  3. `git add package.json package-lock.json && git commit -m "chore(version): bump to vX.Y.Z"`.
  4. PR a `main`; tras el merge, `main.yml` (`auto-tag`) crea el tag `vX.Y.Z` en `main` y dispara `release.yml`.

#### 4.2.2 Deploy (compose-only)

- **Input:** `IMAGE_TAG=vX.Y.Z` + `docker-compose.<env>.yml`.
- **Acciones:** `IMAGE_TAG=vX.Y.Z docker compose -f docker-compose.<env>.yml up -d --force-recreate app`. `docker compose up` hace `pull` de la imagen si no existe localmente. El entrypoint del container ejecuta `prisma migrate deploy` (idempotente) antes de `node server.js` (servidor standalone de Next).
- **Health-check:** el servicio `app` define un healthcheck contra `GET /api/health` en el compose file (ver §4.3).
- **Envs conocidas:** `prod` (`docker-compose.prod.yml`), `test` (`docker-compose.test.yml`).

#### 4.2.3 Rollback

- Rollback = re-deploy con `IMAGE_TAG=<versión anterior>`:
  `IMAGE_TAG=v0.1.2 docker compose -f docker-compose.<env>.yml up -d --force-recreate app`.

#### 4.2.4 `scripts/backup.sh [env]`

- `docker compose -f docker-compose.<env>.yml exec -T db pg_dump -U path path | gzip > data/backup-<env>-<timestamp>.sql.gz`.
- Backup puntual de la BD. El flujo preferido de portabilidad de datos es `GET /api/export` + `POST /api/import` (ver §5).

### 4.3 Compose por entorno

| Archivo | Puerto app | Puerto db | Volume | Imagen |
|---|---|---|---|---|
| `docker-compose.dev.yml` | 3000 | 5432 | `pgdata-dev` | build local (hot-reload) |
| `docker-compose.test.yml` | 3002 | 5434 | `pgdata-test` | `ghcr.io/<user>/path:${IMAGE_TAG}` |
| `docker-compose.prod.yml` | 3001 | 5433 | `pgdata-prod` | `ghcr.io/<user>/path:${IMAGE_TAG}` |

- `test` = stack para el entorno de pruebas. Mismo schema que `prod`, puertos distintos.
- **Regla:** cada entorno tiene su `.env` (`.env.test`, `.env.prod`) en la raíz, fuera del repo, con `IMAGE_TAG` y credenciales. `.env.example` documenta las variables.
- **Regla:** el puerto de la BD no se expone a internet en `prod`. En `test` puede estar expuesto localmente.

### 4.4 CI (GitHub Actions)

#### 4.4.1 `release.yml` — build + push de imagen

- Se dispara por `push: tags: ['v*']` (tags manuales) y por `workflow_call` (invocado desde `main.yml` con `inputs.tag` cuando `auto-tag` crea un tag `v*`).
- Ejecuta `docker/build-push-action` publicando `ghcr.io/<owner>/path:<tag>` y, si `<tag>` es estable (sin `-`), `ghcr.io/<owner>/path:latest`.
- Tras el push, crea el GitHub Release del tag con `gh release create <tag> --generate-notes --prerelease <bool> --title <tag>` (`--prerelease` si el tag contiene `-`). Las notes se autogeneran desde las PRs/commits del tag; no hay assets ni notas manuales.

#### 4.4.2 `main.yml` — CI de calidad + auto-tag

- Se dispara por `push: branches: [main]`.
- Job `quality`: `npm ci`, `npx tsc --noEmit`, `npm run lint` (sin Playwright; el E2E se corre en local antes del merge).
- Job `auto-tag` (`needs: quality`, `permissions: contents: write`):
  - Lee `package.json` (`v<version>`).
  - Si el tag no existe todavía en `origin`, lo crea sobre `HEAD` de `main` y hace `git push origin <tag>`.
  - Nunca sobrescribe ni borra tags existentes.
- Job `release` (`needs: auto-tag`, `if: needs.auto-tag.outputs.app_tag != ''`, `permissions: contents: read, packages: write`):
  - Llama a `./.github/workflows/release.yml` vía `workflow_call` pasando el `app_tag` recién creado (necesario porque `GITHUB_TOKEN` no dispara workflows `on: push: tags`).

#### 4.4.3 Reglas

- **Solo se sube `v*` de `main`.** No hay tags de ramas.
- **La imagen solo se construye desde el tag `v*`.** No hay tags de sub-app.
- **No hay `main` → `latest`** (evita imágenes "borrador" en el registry).
- **GHCR privado:** el repo debe ser privado (o la imagen privada). Se accede con `docker login ghcr.io` (token `GITHUB_TOKEN` o personal).

### 4.5 Dockerfile

- Multi-stage: `node:26-alpine` (build) → `node:26-alpine` (runtime, servidor standalone de Next: `node server.js`).
- **Entrypoint:** `scripts/docker-entrypoint.sh` ejecuta `prisma migrate deploy` (idempotente, vía CLI de Prisma en `/opt/prisma`) y luego `node server.js` (en el entrypoint, no en el CMD del compose; el compose solo levanta el container).
- El build usa `output: "standalone"` de Next; el build copia `src/`, `public/` y las configs de Next; el runtime propaga `.next/standalone` (con `server.js`), `.next/static`, `public/`, `prisma/`, las configs y la CLI de Prisma (`/opt/prisma`) desde el builder; no incluye `node_modules` de la app.
- `.dockerignore` debe excluir `node_modules`, `.next`, `data`, `.git`, `.env*`.
- **Regla:** el Dockerfile no cambia entre releases; el cambio es el código del repo.

### 4.6 Repo hygiene (estado → git)

#### 4.6.1 Lo que está bajo versionamiento

| Elemento | Ruta |
|---|---|
| Código | `src/`, `tests/` |
| Schema + migrations | `prisma/` |
| Docker | `Dockerfile`, `.dockerignore`, `docker-compose.*.yml` |
| Scripts de release | `scripts/` |
| CI | `.github/workflows/` |
| Docs | `docs/`, `README.md`, `AGENTS.md` |
| Version | `package.json`, `package-lock.json` |
| Config | `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `eslint.config.mjs` |

#### 4.6.2 Lo que NO está bajo versionamiento

| Elemento | Razón |
|---|---|
| `.env*` (excepto `.env.example`) | Credenciales y config de entorno |
| `data/` | State runtime (BD, backups) |
| `node_modules/`, `.next/` | Build artifacts |
| `playwright-report/`, `test-results/` | Output de tests |
| `tsconfig.tsbuildinfo` | Build artifact |

#### 4.6.3 Invariant de reproducibilidad

**Con `git clone <repo>` + `docker compose -f docker-compose.<env>.yml up` + una BD Postgres 16 vacía, la app debe levantarse completa y funcional.**

- Si un deploy requiere un step manual que no está en el Dockerfile/entrypoint/CI, es un bug del pipeline.
- Si una migración Prisma no es idempotente, es un bug.

### 4.7 Apuntar a una versión concreta

```bash
# Listar releases disponibles
git ls-remote --tags origin 'v*' --sort=-v:refname | awk -F/ '{print $3}' | head -20

# Ver el código de una versión
git checkout v0.2.0          # detached HEAD

# Desplegar una versión concreta
IMAGE_TAG=v0.2.0 docker compose -f docker-compose.test.yml up -d --force-recreate app     # test
IMAGE_TAG=v0.2.0 docker compose -f docker-compose.prod.yml up -d --force-recreate app   # prod

# Inspeccionar la imagen
docker inspect ghcr.io/<user>/path:v0.2.0
```

### 4.8 Out of scope (release pipeline)

- **Multi-servidor / multi-tenant:** single-user, single-node.
- **CD automático:** el deploy es manual. CI solo construye.
- **Rollback automático:** rollback = re-deploy con `IMAGE_TAG=<versión anterior> docker compose up -d --force-recreate app`.
- **Secrets management:** GitHub Actions secrets + `.env` local.
- **Load testing / staging:** el entorno `test` es un entorno de pruebas, no de staging de carga.

## 5. Migración de App + Contenido

**Objetivo:** exportar e importar la aplicación junto con su contenido entre entornos o máquinas.

**Alcance:** cross-sub-app (infraestructura). Complementa §4, que define el despliegue de la aplicación. La aceptación (`R#`/`X#`/`T#`) está en [`spec/app-migration.md`](spec/app-migration.md).

### 5.1 Objetivo y relación con el release pipeline

El flujo de migración debe permitir generar una exportación verificable y restaurarla en un destino, protegiendo los datos existentes frente a sobrescrituras accidentales.

- El objetivo es exportar y restaurar la app junto con su contenido; ese es el contrato. La implementación concreta no lo limita.
- §4 cubre el camino estándar con acceso a registry (tag → CI → GHCR → `docker compose up`). La migración cubre también el caso sin registry en destino (export local → transporte manual → import).
- Ambos caminos comparten el nombre de imagen (`ghcr.io/<user>/path:<version>`), el `IMAGE_TAG` de los compose files y el mecanismo de migración de schema (`prisma migrate deploy` en el entrypoint).

### 5.2 Variante offline (mecanismo actual)

- **Qué es:** un paquete offline autocontenido (imagen Docker + dump de Postgres) que transporta el sistema completo sin depender de un registry en destino.
- **Estatus:** es una decisión de implementación vigente cubierta por los `T#` de la spec, no un requisito conceptual de que toda futura variante de export/import sea offline.
- **Transporte:** manual (`scp`/`rsync`/USB) y sin cifrado del paquete (single-user, canal de transporte confiable). Esos detalles pertenecen a la variante, no al objetivo general.

### 5.3 Portabilidad lógica de datos (JSON)

Complementa §5.2 para exportar e importar **solo los datos de usuario** de las tres sub-apps de forma portable entre iteraciones y reinicios de BD, sin depender de Docker ni de `pg_dump`. La aceptación (`R#`/`X#`/`T#`) está en [`spec/data-portability.md`](spec/data-portability.md).

- **Formato:** por defecto, `.zip` (`path-export-YYYY-MM-DD.zip`) con `data.json` (envelope versionado `schemaVersion: 2`, `exportedAt`, `appVersion`, `data`) e `attachments/<storageKey>` (binarios). Incluye todas las entidades de BD (`projects`, `documents`, `hazes`, `tags`, `hazeTags`, `documentTags`, `columns`, `cards`, `cardTags`, `comments`, `savedViews`, `attachments`) y excluye preferencias de `localStorage`. Retrocompatibilidad: `GET /api/export?format=json` devuelve el JSON único v1 (`schemaVersion: 1`, sin adjuntos).
- **API:** `GET /api/export` devuelve el `.zip` descargable (`Content-Disposition: attachment`); `POST /api/import` valida el payload (`.zip` o `.json` v1) y ejecuta un **merge transaccional** (`prisma.$transaction`) que conserva IDs cuando no colisionan, reutiliza `Tag` y `Column` existentes por `name` case-insensitive, respeta la jerarquía `Document.parentId` en orden topológico, importa binarios de adjuntos faltantes en `ATTACHMENTS_DIR` y devuelve un resumen de entidades creadas/omitidas.
- **UI + CLI:** la sección de datos en `SettingsModal` consume `GET /api/export` y `POST /api/import`; los scripts CLI (`scripts/export-data.sh`, `scripts/import-data.sh`, expuestos también como `npm run export-data` / `npm run import-data`) operan sobre la misma lógica/formato contra la API del servidor en ejecución (`GET /api/export`, `POST /api/import`).

## 6. Convenciones de código transversales

- **Idioma:** código, commits, PRs, logs y errores en inglés. Documentación de diseño (`docs/`) puede estar en español.
- **Nomenclatura de ramas:** `feat/<scope>`, `fix/<scope>`, `docs/<scope>`, `chore/<scope>` — ver `AGENTS.md`.
- **Commits atómicos:** `<type>(<scope>): <desc>`, ~50 chars, imperativo, minúsculas, sin punto final.

## 7. Servidor MCP embebido

**Objetivo:** exponer un servidor MCP dentro de la propia aplicación Next.js para que clientes externos interactúen con Path de forma autocontenida, reutilizando la lógica de negocio y validación del backend. La aceptación (`R#`/`X#`/`T#`) está en [`spec/mcp-server.md`](spec/mcp-server.md).

- **Transporte y runtime:** Route Handler en `src/app/api/mcp/route.ts` con transporte **MCP Streamable HTTP** en modo stateless por petición mediante `@modelcontextprotocol/sdk`, corriendo dentro del mismo servidor Node de Next.js (sin puerto ni contenedor adicional).
- **Autenticación y activación:** opt-in mediante la variable de entorno `PATH_MCP_TOKEN`. Si no está definida o está vacía, `/api/mcp` responde `503`. Si está definida, exige `Authorization: Bearer <token>` en cada petición (`401` en caso contrario).
- **Reutilización de dominio:** las herramientas MCP comparten con los endpoints REST las funciones de dominio/validación extraídas en `src/lib/domain.ts` (parsing de `dueDate`, creación de comentarios) y en `src/lib/mcp/sort.ts` (orden denso de inserción de documentos y cards), garantizando consistencia de `completedAt`, tags case-insensitive, jerarquía `parentId` y protección de `<Task>` en documentos.

## 8. Adjuntos y almacenamiento de binarios

**Objetivo:** almacenar y servir imágenes y archivos adjuntos para Haze, Ground y Summit sin inflar PostgreSQL. La aceptación (`R#`/`X#`/`T#`) está en [`spec/attachments.md`](spec/attachments.md).

- **Almacenamiento:** los binarios se guardan en filesystem local (`ATTACHMENTS_DIR`, montado como volumen persistente en `docker-compose.*.yml`) y sus metadatos (`Attachment` con relación opcional a `Haze`, `Document` o `Card`) viven en PostgreSQL.
- **API y seguridad:** `POST /api/attachments` (`multipart/form-data`, límite configurable por `MAX_ATTACHMENT_SIZE_MB`, default `25` MB) y `GET /api/attachments/[id]` con streaming, `X-Content-Type-Options: nosniff` y `Content-Disposition: inline` restringido a imágenes raster seguras y PDF (`attachment` para `svg`, `html` y el resto).
- **Portabilidad y migración:** `GET /api/export` y `POST /api/import` evolucionan a paquete `.zip` (`data.json` `schemaVersion: 2` + carpeta `attachments/`), manteniendo retrocompatibilidad al importar `.json` `schemaVersion: 1`. Los scripts de `app-migration` incluyen el volumen/directorio de adjuntos.

## 9. Usabilidad móvil y PWA

**Objetivo:** hacer Path instalable como PWA online y operable en viewports móviles (`< 768 px`) sin alterar el flujo desktop. La aceptación (`R#`/`X#`/`T#`) está en [`spec/mobile-usability.md`](spec/mobile-usability.md).

- **PWA (manifest + Service Worker mínimo + topbar iOS 26+):** `src/app/manifest.ts` expone `/manifest.webmanifest` (`start_url: "/"`, `display: "standalone"`, iconos PNG `192×192` y `512×512`). `src/app/layout.tsx` declara `appleWebApp` (`capable: true`, `statusBarStyle: "default"`). Para que en `UIWebClip` de iOS 26+ el color de la topbar se propague a la barra de estado y WebKit desactive el blur nativo de borde superior (`UIScrollEdgeEffect`): (1) `ThemeSync` (`useLayoutEffect` en `src/app/providers.tsx`) y el script pre-paint de `layout.tsx` sincronizan `data-app` en `<html>` con `html, body { background: var(--topbar-bg); }` en `globals.css` (además de `meta[name="theme-color"]`), y (2) los `<header>` móviles de Haze, Ground y Summit se anclan con `position: fixed; top: 0; inset-x: 0` acompañados de su spacer `.topbar-safe` en el flujo. Un componente cliente registrado en `Providers` registra `public/sw.js` en producción (estrategia *network-first* / pass-through para `/api/*`, sin caché de datos offline). Solo en desarrollo, la sección **General** del modal de Ajustes expone el botón «Recarga sin caché (dev)», que desregistra el service worker, elimina las caches y recarga la página para depurar caché de SW.
- **Detección de nueva versión en cliente/PWA:** `GET /api/health` incluye `version` (leída de `package.json`) con cabecera `Cache-Control: no-store` y `dynamic = "force-dynamic"` para que cada consulta llegue al servidor. Un componente cliente montado en `Providers` compara la versión embebida en el build cliente (`package.json` `version`) con la reportada por `/api/health` al recuperar visibilidad o foco (`visibilitychange` a `visible` y `focus`), aplicando un *cooldown* mínimo de 60 s entre comprobaciones. Si difieren y el aviso no ha sido descartado en la sesión actual, muestra un banner/toast discreto i18n (`es`/`en`, respetando `env(safe-area-inset-bottom)`) con acción «Actualizar» (que limpia `window.caches` si hubiera entradas, solicita `registration.update()` al Service Worker y ejecuta `window.location.reload()`) y botón `×` para descartar.
- **App de inicio (`path.homeApp`):** `SettingsModal` persiste la sub-app inicial (`haze` | `ground` | `summit`) en `localStorage["path.homeApp"]` y en la cookie `path.homeApp` (vía `document.cookie`), de modo que `src/app/page.tsx` lee `cookies()` en el servidor y renderiza directamente la sub-app elegida en `/`.
- **Drawer móvil en Ground y swipe en topbar:** en `< 768 px`, el `<aside>` de Ground usa posicionamiento superpuesto (`w-64` desplazado por `translateX`) con backdrop y seguimiento táctil 1:1 ligado al dedo tanto al abrir desde el borde izquierdo (`x <= 24 px`) como al cerrar deslizando hacia la izquierda sobre el drawer o backdrop; un hook compartido (`src/lib/useTopbarSwipe.ts`) conectado al `<header>` de Haze, Ground y Summit detecta swipe horizontal táctil con umbral dinámico (`|dx| > 26% del ancho del viewport` y `|dx| > |dy| * 1.2`, deadzone de entrada `|dx| <= 12 px`) para navegar `Haze ↔ Ground ↔ Summit` deteniéndose en los extremos, con drag preview de la superficie propia de cada ruta (`viewportRef` en `/haze`, `mainRef` en Ground, `rootRef` en Summit; en Capture no hay swipe; ver [`spec/mobile-usability.md`](spec/mobile-usability.md) R9 para la superficie de cada sub-app).

## 10. Previews de enlaces

**Objetivo:** obtener y renderizar metadatos ligeros de enlaces independientes en los editores MDX de Haze, Ground y Summit sin acoplar el formato Markdown ni requerir migraciones de esquema. La aceptación (`R#`/`X#`/`T#`) está en [`spec/link-previews.md`](spec/link-previews.md).

- **Preferencia en cliente:** `SettingsModal` y el hook de preferencia persisten el modo en `localStorage["path.linkPreviewMode"]` (`"off"` | `"compact"` | `"rich"`, por defecto `"compact"`), sincronizado entre pestañas/componentes mediante evento custom y `storage`.
- **Endpoint y caché:** `GET /api/link-preview?url=...` resuelve:
  - **Enlaces internos de Path** (`/ground?doc=<id>`, `/summit/card/<id>`, o URL absoluta same-origin equivalente): consulta directa a Prisma (`Document` + `Project` o `Card` + `Column`) sin petición HTTP saliente y sin caché persistente para reflejar renombres al instante.
  - **URLs externas (`http:` / `https:`):** validación previa contra SSRF (rechazo de hostnames locales e IPs privadas/reservadas tras resolución DNS), timeout corto (~4 s), lectura acotada del HTML inicial para extraer `<title>` y meta Open Graph (`og:title`, `og:description`, `og:image`, favicon) y caché LRU en memoria del servidor (TTL 24 h) además de caché de sesión en cliente.
- **Integración en editores:** `MarkdownEditor` (Ground/Summit) y `HazeEditor` (Haze, habilitando `linkPlugin` de `@mdxeditor/editor`) interceptan el pegado de URLs sueltas para insertar un enlace Markdown estándar y renderizan las previews debajo de párrafos que contengan únicamente un enlace, aplicando las clases del Design System sin bloquear la edición ni mostrar errores si la obtención falla.

## 11. Gestión global de Tags y propuestas de revisión

**Objetivo:** administrar el catálogo transversal de `Tag` sin añadir una ruta dedicada ni alterar `AppSwitcher`. La aceptación (`R#`/`X#`/`T#`) está en [`spec/tag-management.md`](spec/tag-management.md).

- **API:** `GET /api/tags?includeCounts=true` devuelve conteos por sub-app (`hazeCount`, `docCount`, `cardCount`) e `isAutoGenerated`; `PATCH /api/tags/:id` soporta `name` (validación + `409` en colisión case-insensitive) además de `color`; `POST /api/tags/merge` ejecuta en `prisma.$transaction` el remapeo de `HazeTag` (prevaleciendo `manual`), `DocumentTag` y `CardTag` hacia el destino y borra el origen; `DELETE /api/tags/:id` elimina el tag y sus pivotes en cascada.
- **Propuestas (`TagReviewProposal`):** tabla ligera en Prisma para propuestas pendientes del revisor (`kind`: `merge` | `rename` | `delete`, `sourceTagId`, `targetTagId?`, `suggestedName?`, `reason`, `status`: `pending` | `dismissed`), consumida vía `GET /api/tag-proposals` y `POST /api/tag-proposals/:id/{approve,dismiss}`.
- **UI:** panel `TagManagerPanel` embebido en la sección **Tags** de `SettingsModal` con soporte de selección múltiple para fusión y borrado en lote, accesible desde el botón de Ajustes de la topbar (pestaña **Tags**, junto a `AppSwitcher`) y mediante acción directa en `CommandPalette` (`⌘K` / `Ctrl+K`), que abre `SettingsModal` directamente en la sección **Tags**.
