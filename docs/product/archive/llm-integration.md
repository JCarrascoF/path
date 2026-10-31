# LLM Integration (fuera de scope del MVP)

**Fuente:** `tech-definition.md` §4 (original, pre-reestructuración)
**Estado:** Archivado. Fuera de scope del MVP según `docs/product/vision.md` §7.
**Uso:** Referencia para si se reconsidera la integración de IA/LLM en una fase posterior.

## Trigger 1: Post-Captura (Haze)

- **Input:** Texto de la nueva `Note`.
- **Prompt:** "Analiza esta nota. 1. Genera 3 tags relevantes. 2. Busca en la base de datos notas similares (embeddings o keyword search simple) y devuelve sus IDs."
- **Output:** `{ tags: ["web", "ui"], similarNoteIds: ["123"] }`
- **Acción:** Guardar tags. Si hay similares, mostrar badge "Posible duplicado" en la UI de gestión.

## Trigger 2: Post-Edición de Doc (Ground)

- **Input:** Contenido MD del documento activo.
- **Prompt:** "Resume este documento en 3 puntos clave. Sugiere una estructura de headings si parece desordenado."
- **Output:** JSON con resúmenes o sugerencias.
- **UI:** Botón "AI Assist" en el editor que muestra un panel lateral con las sugerencias.
