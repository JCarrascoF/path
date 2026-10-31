 
 
 1. Spec funcional (documento de verdad, con @owner y @last-verified)
 2. Tests E2E (Playwright) que codifican cada assert de la spec
 3. Código que pasa los tests

 El spec se versiona en git, y cuando un assert del test falla, el primer paso es: ¿la spec es correcta? Si no →
 actualizar spec. Si sí → fix código.

 Te propongo la estructura:

 ```
   SPEC/
     ground-view.md     ← la definición funcional de esta vista
     CHANGELOG.md       ← log de cambios de specs (fecha + qué cambió + por qué)
   tests/
     spec/
       01-create-project.spec.ts
       02-select-project.spec.ts
       ...
       18-edge-cases.spec.ts
     final/
       lint.spec.ts
       tsc.spec.ts
       build.spec.ts
     helpers/
       project.ts       ← helpers de Playwright (createProject, createDoc, etc.)
 ```

 Regla de oro que te propongo para el spec:

 ```markdown
   ## §1 Crear proyecto

   ### Requirements
   - R1.1: Click en "+" al lado del título "Proyectos" (no en sidebar inferior)
   - R1.2: Aparece un form inline debajo de la lista con un input
   - R1.3: Enter con texto no vacío → crea proyecto, se selecciona, form cierra
   - R1.4: Escape (con texto vacío o no) → cierra el form sin crear
   - R1.5: El form no pierde el focus al resolver la query de proyectos

   ### Non-requirements (explícitamente NO se quiere)
   - X1.1: No existe botón "+ New Project" en la parte inferior
   - X1.2: No existe botón "+ doc" dentro del árbol (solo en hover de cada doc)

   ### Acceptance (cómo lo verifica el test)
   - T1.1: `page.getByRole('button', { name: 'Nuevo proyecto' })` visible
   - T1.2: `page.getByPlaceholder('Nombre del proyecto…')` visible tras click
   - T1.3: `page.getByRole('button', { name: 'Mi proyecto' })` visible en la sidebar
   - ...
 ```

 Cada R tiene un T que lo verifica 1:1. Cuando el código diverge, el test falla, y el fix es: código → test → spec
 (si el spec estaba equivocado, se actualiza el spec y el test).

 Para tu caso concreto, mi propuesta:

 1. Muevo USER-TEST.md → SPEC/ground-view.md con la estructura de arriba (requirements + non-reqs + acceptance).
 2. Apliqué los cambios D1–D3, D5–D7 al código (5–10 líneas cada uno).
 3. Instalo Playwright + Testcontainers, configuro playwright.config.ts.
 4. Escribo los 16 specs (uno por sección) + 3 finales (lint/tsc/build).
 5. Corro todo y lo dejo en verde.

 Esto es bastante trabajo (el spec con la estructura completa + 16 specs + infra). ¿Voy por la línea?
