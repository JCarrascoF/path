---
status: defined
owner: TBD
---

# Path — Environment Variable Configuration

> Convención de nombrado y categorías de las variables de entorno que usa `path`
> (proceso de la app, sidecar `ai`, y orquestación compose/deploy).

Relación con [`technical.md`](../technical.md): §2 registra este contrato transversal
y referencia esta spec. El catálogo por variable y sus defaults viven en
[`.env.example`](../../../.env.example) y [`docs/operations.md`](../../operations.md);
aquí no se duplican.

Convenciones: `R#` = requisito, `X#` = no-requisito (exclusión), `T#` = test de aceptación.

## §1 Reglas de nombrado

- **R1:** Toda variable leída por el proceso de la app (`src/**`) usa el prefijo `PATH_`.
  Aplica a la configuración de la app (URLs y modelos de sidecars IA, umbrales y
  cadencia de autotagging, token MCP, inspector IA).
- **R2:** Las variables propias de la orquestación/infraestructura (compose, deploy,
  `Dockerfile`), del sidecar `ai`, de identificadores de recursos externos (catálogo
  de modelos HF) o de estándares universales **no** llevan prefijo `PATH_`. El
  entorno es plano y compartido (app + db + `ai-init` + `ai`), de modo que el prefijo
  comunica propiedad: `PATH_*` = app; sin prefijo = infraestructura/sidecar/estándar.
- **R3:** Excepciones documentadas — variables que lee la app pero que **no** llevan
  prefijo, por una razón justificada:
  - `DATABASE_URL`, `NODE_ENV`: estándares universales del ecosistema Prisma/Node; no
    se renombran.
  - `COMPOSE_PROFILES`: variable nativa de compose; la app solo la lee para detectar si
    el perfil `ai` está activo (ver [`docs/operations.md`](../../operations.md)).
  - `JEV_HF_REPO`, `LLM_HF_REPO`: catálogo de modelos del sidecar; la app los usa solo
    como *fallback* del nombre de modelo cuando `PATH_JEV_MODEL` / `PATH_LLM_MODEL` no
    están definidos (ver [`docs/operations.md`](../../operations.md)).

## §2 Exclusiones

- **X1:** No se renombran `DATABASE_URL`, `NODE_ENV` ni `POSTGRES_PASSWORD` (estándares
  universales).
- **X2:** No se prefijan las variables que leen únicamente compose, el sidecar o los
  scripts de infraestructura (`IMAGE_TAG`, `APP_PORT`, `APP_BIND`, `GITHUB_USER`,
  `LLAMA_SERVER_IMAGE`, `LLAMA_THREADS`, `AI_CTX_SIZE`, `HF_TOKEN`, `MODELS_DIR`).
- **X3:** `ATTACHMENTS_DIR` y `MAX_ATTACHMENT_SIZE_MB` las lee la app (`src/lib/attachments.ts`)
  pero hoy no llevan prefijo. Su estandarización (`PATH_ATTACHMENTS_DIR`,
  `PATH_MAX_ATTACHMENT_SIZE_MB`) queda **diferida**: toca ~13 archivos (código, los 3
  compose, `Dockerfile`, helper de tests, E2E `42-attachments`, y la spec activa
  `attachments.md`) y es un cambio ruptivo de la config de contenedor. Se registra como
  unidad diferida en *Pendiente de especificar* de [`docs/PLAN.md`](../../PLAN.md). Mientras
  tanto, `T1` las admite en su lista de excepciones.
- **X4:** No hay alias ni retrocompatibilidad para nombres antiguos: `path` es
  single-user y la migración consiste en actualizar `.env` y los compose en un paso.

## §3 Tests de aceptación

- **T1 (guard):** todo `process.env.<NAME>` referenciado en `src/**` es `PATH_*` o
  pertenece a la lista `{R3} ∪ {ATTACHMENTS_DIR, MAX_ATTACHMENT_SIZE_MB}`. Implementado
  como `testCommand` de bash en `tests/e2e/47-env-config.spec.ts` (mismo enfoque que
  `25-release-pipeline.spec.ts`). Si la app lee una variable nueva sin prefijo y no se
  añade a `R3`, este test falla.
- **T2 (documentación):** `.env.example` incluye la convención de nombrado (comentario
  de cabecera) y referencia esta spec.