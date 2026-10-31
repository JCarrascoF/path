### 1. Filosofía y UI/UX: "Captura vs. Procesamiento"

El producto se divide estrictamente en dos estados mentales con interfaces diferenciadas para evitar la fatiga cognitiva.

- **Modo Captura (Interfaz 1 - "Escupir Ideas")**
  - **Objetivo:** Velocidad absoluta. Sin distracciones.
  - **UX:** Pantalla limpia, campo de texto a pantalla completa o prominente. Sin "ruido visual" ni formatos complejos al momento de grabar.
  - **Acción:** Entrada rápida de texto, conceptos o recuerdos.
  - **Clasificación Inicial:**
    - _Manual:_ Tags rápidos (si no es intrusivo).
    - _Automática (LLM):_ Un modelo ligero sugiere tags o detecta referencias a proyectos existentes.
- **Modo Procesamiento (Interfaz 2 - "Digerir y Organizar")**
  - **Objetivo:** Orden, asociación y estructura.
  - **UX:** Interfaz sosegada, lista tipo tabla o kanban, enfoque en gestión.
  - **Acciones:** Releer, editar (Markdown), mergear, mover a contenedores, convertir en proyectos.

---

### 2. Arquitectura de Datos y Lógica de Negocio

La estructura de datos evoluciona desde datos crudos hasta ejecución planificada:

```mermaid
graph TD
    A[Idea Cruda / Nota] -->|Tags Manuales o LLM| B(Baúl / Contenedor)
    B -->|Agrupación / Merge Manual| C(Cluster de Conceptos)
    C -->|Acción Explícita| D(Proyecto / Doc Padre)
    D -->|Extracción de Metadatos| E(Tarea)
    D -.->|Contenido| F(Documentación Markdown)
    E -->|Estado/Fecha| G(Calendario / Prioridad)
```

#### A. Gestión de Ideas (La Nube de Ideas)

- **Baúles (Vaults/Containers):** Grupos lógicos para evitar que todo sea una "nube genérica".
  - _Vista:_ Lista ordenada por fecha (ascendente/descendente) para limpiar lo antiguo o ver lo nuevo.
  - _Acción:_ **Mergear notas** (simple concatenación de texto) para unificar ideas relacionadas antes de estructurarlas.
- **Inteligencia Artificial (Backend):**
  - Detección de similitud semántica entre notas nuevas y antiguas.
  - _Mecanismo de Confianza:_
    - _Similitud Alta:_ Merge automático o sugerencia fuerte.
    - _Similitud Dudosa:_ Prompt al usuario ("¿Quieres vincular esta nota con [Nota Antigua]?").
    - _Desvinculación:_ Siempre debe ser posible revertir un merge o separar notas vinculadas incorrectamente.

#### B. Gestión de Documentación (Estilo Notion Lite)

- **Proyectos:** Un proyecto es una "carpeta padre" o espacio individual dentro de la herramienta de documentación.
- **Formato:** Markdown puro (`MD`) con _live editing_ y _rendering_ en tiempo real. Sin "fantasía" excesiva, funcionalidad pura de escritura técnica/draft.
- **Jerarquía:** Permite documentación anidada bajo el proyecto.

#### C. Gestión de Tareas (Ejecución)

- **Modelo Simple:** `Título`, `Descripción`, `Estado`, `Due Date`.
- **Origen:**
  1.  _Sueltas:_ Creación directa rápida.
  2.  _Vinculadas (Recomendado):_ Se genera desde un **Proyecto**.
- **Sincronización Automática:** Si una tarea nace de un Proyecto, hereda el Título y Descripción del documento padre.
  - _Beneficio:_ Al editar el documento del proyecto, la tarea se actualiza (o al menos mantiene el contexto actualizado), evitando duplicar información y mantener la coherencia entre "lo que pensamos" (Doc) y "lo que hacemos" (Tarea).

#### D. Calendario y Recordatorios

- **Priorización Visual:** Las tareas se van "enciendiendo" o resaltando visualmente a medida que se acerca la _Due Date_.
- **Objetivo:** Crear urgencia gradual sin necesidad de notificaciones push constantes.

---

### 3. Flujo de Usuario Ideal (User Story)

1.  **Lunes (Captura):**
    - El usuario entra a la app. Ve el campo de texto grande.
    - Escribe: _"Idea: Hacer un dashboard de metadatos para la web. Usar React."_
    - Sale de la app en 5 segundos.

2.  **Miércoles (Procesamiento):**
    - El usuario entra en "Modo Gestión".
    - Ve la nota del lunes. El LLM ha sugerido el tag `WebDev` y ha detectado similitud con una nota antigua sobre "Stack técnico".
    - El usuario decide: "Merge" ambas notas en el **Baúl "Proyectos Web"**.
    - Edita el texto conjunto, estructura las ideas en Markdown.
    - Clic en **"Convertir en Proyecto"**. Se crea la carpeta "Dashboard Metadatos" con ese contenido como README.

3.  **Jueves (Ejecución):**
    - Dentro del proyecto "Dashboard Metadatos", el usuario cree una Tarea: _"Configurar repo base"_.
    - La tarea hereda el título del proyecto para contexto.
    - Asigna _Due Date_ para el Viernes.

4.  **Viernes (Urgencia):**
    - En la vista de tareas, la tarea "Configurar repo" aparece resaltada por proximidad a la fecha.
    - El usuario la completa.

---

### 4. Resumen de Funcionalidades Clave (MVP)

| Módulo             | Funciones Principales | Detalle Técnico/UI                                                                                   |
| :----------------- | :-------------------- | :--------------------------------------------------------------------------------------------------- |
| **Entrada Rápida** | Nota simple           | UI limpia, sin barra lateral inicial, foco en textarea.                                              |
| **Organización**   | Baúles & Merging      | Vista lista por fecha. Acción de unir textos. Sugerencias de LLM para linking.                       |
| **Documentación**  | Proyectos & MD        | Renderizador de Markdown. Estructura de carpetas. Sin bloques complejos (estilo Notion minimalista). |
| **Tareas**         | CRUD Tareas           | Vinculación bidireccional (opcional) o unidireccional con Doc. Herencia de metadatos.                |
| **Tiempo**         | Prioridad por Fecha   | Cálculo dinámico de estilo CSS/clase para resaltar tareas según proximidad a _due date_.             |

### Puntos Críticos a Resolver en Desarrollo

1.  **El "Ruido" de los Tags:** Si los tags manuales son lentos, priorizar la clasificación automática por LLM en el backend de forma asíncrona. Al abrir la vista de gestión, los tags ya deberían estar "calculados" o sugeridos.
2.  **La Integridad del Merge:** Si se mergean notas, ¿qué pasa con la metadatos (fecha, tags)? Debe conservarse la historia o combinarse inteligentemente para no perder contexto.
3.  **Performance del LLM:** El LLM no debe bloquear la captura. La asociación inteligente debe ocurrir en segundo plano tras guardar la nota.
