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

**Estado:** `defined` — pendiente de formalizar en spec.

Decisión de producto: **una paleta light/dark compartida por toda la app** (Haze, Ground, Summit). El modo se decide por preferencia de sistema (y se puede sobreponer manualmente si la app lo permite). La decisión técnica del *mechanism* (clase en `<html>` + variables CSS + `usePrefersDark`) vive en [`technical.md §Tema`](technical.md#3-tema).

### 2.2 Navegación entre sub-apps

**Estado:** `defined` — pendiente de formalizar en spec.

Cada sub-app se sirve en su path propio: `/haze`, `/ground`, `/summit` (cuando exista). **No hay homepage**: el root `/` redirige a `/haze` (la sub-app de captura). Las sub-apps se recorren por un icono en el header de cada una (Haze ↔ Ground ya existente; Summit aún por definir) y/o directamente por URL. La decisión técnica del routing (`src/app/page.tsx` con `redirect("/haze")` + `src/app/ground/page.tsx`) vive en [`docs/haze/technical.md §7`](../haze/technical.md#7-routing).

> **Nota:** la redirección `/` → `/haze` es una decisión de *default* del producto, no una limitación técnica. Si el usuario quiere cambiar la vista por defecto del root en el futuro, se decide como producto (no se hace "mover" ninguna sub-app).

### 2.3 Onboarding

**Estado:** out of scope para el MVP. Single-user, self-hosted. El usuario ya sabe qué es Path.

## 3. Decisiones pendientes

| # | Decisión | Estado |
|---|---|---|
| P1 | El toggle manual de tema (sobreponer a `prefers-color-scheme`) | pendiente de definir |
| P2 | Mecanismo de navegación entre sub-apps (URL vs. UI) | ya definido — ver §2.2: cada sub-app en su path propio, root redirige a `/haze`, navegación por icono en header + URL |
| P3 | Comportamiento de datos exportables (qué se incluye en un export) | ya definido — ver `technical.md §5` |

## 4. Out of scope (decisión global)

- Colaboración multiusuario.
- IA / LLM en el flujo Haze→Ground (se menciona en `vision.md §4` como *sugestión* pero queda out de scope MVP).
- Modo multi-skin / personalización de paleta.
