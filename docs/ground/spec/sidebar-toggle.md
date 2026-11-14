---
status: done
owner: TBD
---

# Ground — Spec del toggle de la barra lateral

> `sidebar-toggle.md` — el botón `≡` del header colapsa/expands el sidebar (w-64 ↔ w-0). `Escape` cierra.

**E2E:** [`tests/e2e/15-sidebar-toggle.spec.ts`](../../../tests/e2e/15-sidebar-toggle.spec.ts) — un archivo por spec; cada `T#` de abajo es un `test()` de ese archivo.

## 1. Contexto

- El sidebar izquierdo (`Ground — + Proyecto` + árbol de proyectos) existe desde `project-tree.md` R1.
- Anteriormente el botón `≡` abría un overlay `absolute inset-y-0 left-0 z-20` con backdrop `fixed inset-0 z-10 bg-black/40`; no movía el contenido, lo cubría.
- Con el cambio a toggle (`w-64` ↔ `w-0 border-r-0 overflow-hidden`), el botón `≡` muestra/oculta el sidebar de forma inline (el contenido se re-expande).

## 2. Requisitos

- **R1:** El botón `≡` del header (aria-label "Ocultar barra lateral" / "Mostrar barra lateral", `aria-pressed` refleja el estado) **togglea** la visibilidad del sidebar. Estado inicial: visible.
- **R2:** El botón es el único control del sidebar en el header. No hay otro botón de toggle.
- **R3:** Con el sidebar oculto, el contenido principal (header + editor) ocupa todo el ancho disponible; el `border-r` del sidebar se oculta (clase `border-r-0`).
- **R4:** No hay handler global de `Escape` que cierre la sidebar (antes del cambio, el handler de `page.tsx` cerraba el sidebar en cualquier `keydown` con `key === "Escape"`, lo que provocaba que la sidebar se cerrara sola durante `renameDocUi` / `createChildUi` / etc. — causa de 27 fallos E2E). El `Escape` no afecta la visibilidad del sidebar.

## 3. Casos no soportados

- **X1:** No hay persistencia de la visibilidad del sidebar (al recargar, vuelve a visible). No se guarda en `localStorage`.
- **X2:** No hay responsive/mobile que afecte la visibilidad por viewport (el toggle funciona igual a cualquier ancho).
- **X3:** No hay animación de colapso/expansión más allá de la `transition-all` estándar del `<aside>`.

## 4. Tests E2E

> Corresponden 1:1 a `tests/e2e/24-sidebar-toggle.spec.ts`.

- **T1** (toggle): con un doc abierto, el botón `≡` (aria-pressed=true) se pulsa → sidebar `w-0`, breadcrumb del header sigue visible, botón con aria-pressed=false; se pulsa de nuevo → sidebar `w-64` de nuevo, aria-pressed=true. `Escape` (cualquier `keydown` con `key === "Escape"`) NO cierra la sidebar.
