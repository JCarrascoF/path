# IDEAS — Ground

Ideas de futuro para revisar, analizar y decidir si encajan con el producto.
Ninguna de estas ideas está en el scope actual del MVP.

---

## IA / LLM

### 1. Tags automáticos en Sky (post-captura)

- **Origen:** `tech-definition.md`, `first-draft.md`
- **Planteamiento:** Tras guardar una nota, un job async llama a un LLM que genera 3 tags relevantes y busca notas similares (embeddings o keyword search).
- **Trigger:** `POST /api/notes` → job async.
- **Output:** `{ tags: [...], similarNoteIds: [...] }`
- **UI:** Tags aparecen automáticamente. Badge "Posible duplicado" en la lista de gestión.
- **Beneficio:** Reduce fricción de clasificación. El usuario no tiene que etiquetar manualmente.
- **Riesgo:** Latencia, coste de API, necesidad de Redis/cola para jobs async.
- **Criterio para reconsiderar:** Cuando el volumen de notas haga tedioso el tagging manual (>50 notas/semana).

### 2. Detección de similitud / duplicados

- **Origen:** `first-draft.md`
- **Planteamiento:** El LLM compara la nota nueva contra el corpus existente.
  - Similitud alta → merge automático o sugerencia fuerte.
  - Similitud dudosa → prompt: "¿Quieres vincular esta nota con [Nota Antigua]?"
  - Siempre revertible.
- **Mecanismo:** Embeddings (vector DB) o LLM con contexto de notas relevantes.
- **Beneficio:** Evita acumulación de ideas repetidas.
- **Riesgo:** Falsos positivos, complejidad de vector DB (pgvector, Qdrant...).
- **Criterio para reconsiderar:** Cuando el merge manual deje de ser suficiente (>100 notas).

### 3. "AI Assist" en el editor de docs (Ground)

- **Origen:** `tech-definition.md`
- **Planteamiento:** Botón "AI Assist" en el editor. El LLM recibe el contenido MD y devuelve:
  - Resumen en 3 puntos clave.
  - Sugerencia de estructura (headings) si el doc parece desordenado.
- **UI:** Panel lateral con sugerencias. No modifica el doc, solo propone.
- **Trigger:** On-demand (botón explícito), nunca automático.
- **Beneficio:** Acelera la estructuración de docs largos.
- **Riesgo:** El usuario debe confiar/revisar. No aplica a docs cortos.
- **Criterio para reconsiderar:** Cuando se documenten proyectos >5 páginas y la estructuración sea fricción.

### 4. Sincronización inteligente Tarea-Doc

- **Origen:** `first-draft.md` (punto crítico #2)
- **Planteamiento:** Si un doc se edita significativamente, el LLM detecta si una tarea vinculada (`sourceDocId`) necesita actualización de título/descripción.
- **UI:** Alerta en la tarea: "El doc de origen ha cambiado. Actualizar?"
- **Beneficio:** Mantiene coherencia doc↔tarea sin que el usuario tenga que sincronizar a mano.
- **Criterio para reconsiderar:** Cuando los docs evolucionen mucho y las tareas queden desactualizadas.

---

## UX / Features

### 5. Búsqueda global por contenido

- **Origen:** `phase-1.md` (out of scope)
- **Planteamiento:** Búsqueda full-text en títulos + contenido de docs. Postgres FTS (`tsvector`) o Meilisearch.
- **Criterio para reconsiderar:** Cuando haya >30 docs y la navegación por árbol no sea suficiente.

### 6. Drag-and-drop en el tree

- **Origen:** `phase-1.md` (V2)
- **Planteamiento:** Reemplazar botones ↑↓ con DnD nativo o librería (dnd-kit, react-dnd).
- **Criterio para reconsiderar:** Cuando la reordenación manual sea frecuente y los botones resulten lentos.

### 7. Exportación a PDF / HTML

- **Origen:** `phase-1.md` (out of scope)
- **Planteamiento:** Renderizar el doc MD a PDF (puppeteer) o HTML standalone.
- **Criterio para reconsiderar:** Cuando se necesite compartir docs fuera de la app.

### 8. Calendario visual de tareas

- **Origen:** `first-draft.md`
- **Planteamiento:** Vista de calendario (mes/semana) donde las tareas se ubican por dueDate. No solo lista.
- **Criterio para reconsiderar:** Cuando el volumen de tareas con fechas haga opaca la vista de lista.

### 9. Notificaciones / recordatorios

- **Origen:** `first-draft.md`
- **Planteamiento:** Alertas (in-app o push) cuando una tarea se acerca al dueDate.
- **Criterio para reconsiderar:** Cuando el resalte visual no sea suficiente para generar urgencia.

### 10. Subtareas / dependencias

- **Planteamiento:** Tareas con sub-tareas o dependencias (A bloquea B).
- **Criterio para reconsiderar:** Cuando los proyectos tengan >10 tareas y la lista plana no sea suficiente.

---

## Arquitectura / Infra

### 11. Multi-usuario / Colaboración

- **Origen:** `product.md` (single-user implícito)
- **Planteamiento:** Auth (magic link, OAuth), perfiles, permisos por proyecto. Colab en tiempo real (CRDT / Yjs).
- **Criterio para reconsiderar:** Nunca para el MVP. Solo si el producto evoluciona a herramienta de equipo.

### 12. Plugin system / Integraciones

- **Planteamiento:** API pública para que otras herramientas (calendario externo, Jira, Linear) lean/escriban tareas y docs.
- **Criterio para reconsiderar:** Cuando se necesite conectar con herramientas existentes.

### 13. Mobile native

- **Planteamiento:** App nativa (React Native / Flutter) para captura rápida desde el móvil.
- **Criterio para reconsiderar:** Cuando la captura desde web móvil resulte insuficiente.

### 14. Backups automáticos

- **Planteamiento:** Script `pg_dump` nightly + retención 7 días. O integración con S3/local.
- **Criterio para reconsiderar:** Inmediato si la app se usa a diario (aunque sea single-user).

---

## Notas

- Cada idea debe evaluarse contra los principios del producto (§1 PLAN-DEFINITION): separación de estados mentales, minimalismo funcional, single-user self-hosted.
- Si una idea rompe un principio, se descarta o se reformula.
- Este archivo no es un backlog. Es un parking para ideas que **aún no cuadran** pero que no hay que olvidar.
