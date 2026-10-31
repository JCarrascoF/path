### 📄 Documento 1: Producto y Concepto Global

**Título:** Ground: Visión, Filosofía y Flujo de Usuario
**Versión:** 1.0
**Objetivo:** Definir el "Por qué" y el "Cómo" desde la perspectiva del usuario.

#### 1. Resumen Ejecutivo

**Ground** es un sistema operativo para el trabajo intelectual que resuelve la disonancia entre la velocidad de la captura mental y la necesidad de estructura y ejecución. No es un simple gestor de notas; es un pipeline que transforma ideas crudas ("Sky") en documentos estructurados ("Ground") y finalmente en acciones ejecutables ("Steps").

La herramienta se basa en la metáfora de **aterrizar**: tomar lo que flota en la cabeza, darle forma, documentarlo con claridad y extraer las tareas concretas que lo materializan.

#### 2. Filosofía de Diseño

- **Separación estricta de estados mentales:**
  - **Sky (Captura):** Rápida, limpia, sin fricción. Cero ruido visual.
  - **Ground (Procesamiento/Doc):** Reflexiva, estructurada, enfocada. Aquí se piensa, se edita y se organiza.
  - **Steps (Ejecución):** Operativa, temporal, orientada a resultados.
- **Minimalismo Funcional:** Sin "fantasía" visual innecesaria. La documentación usa Markdown puro para mantener la portabilidad y la claridad.
- **IA como Copiloto, no como dueño:** El LLM sugiere, agrupa y resume, pero el usuario siempre tiene la última palabra (y la capacidad de revertir cualquier acción automática).

#### 3. Arquitectura de Conceptos (Las 3 Patas)

| Módulo            | Nombre Metafórico | Función Principal                              | Estado del Usuario                |
| :---------------- | :---------------- | :--------------------------------------------- | :-------------------------------- |
| **Captura**       | **Sky**           | Volcado rápido de ideas, recuerdos, conceptos. | Veloz, creativo, no lineal.       |
| **Documentación** | **Ground**        | Espacio de trabajo. Estructura, jerarquía, MD. | Concentrado, analítico, ordenado. |
| **Ejecución**     | **Steps**         | Tareas con estado, fechas y prioridad.         | Operativo, urgente, lineal.       |

#### 4. Flujo de Valor (User Journey)

1.  **Disparo (Sky):** El usuario tiene una idea. Entra en la app, ve un campo de texto grande y limpia.
    - _Acción:_ Escribe y guarda en segundos.
2.  **Aterrizaje (Ground):** El usuario entra en modo gestión.
    - _Proceso:_ Revisa sus "Sky" items. El sistema (LLM) sugiere agrupaciones.
    - _Decisión:_ El usuario decide que estas ideas forman un proyecto.
    - _Acción:_ Crea un **Proyecto** (Carpeta Padre) y transfiere/edita las ideas en **Documentos Markdown**.
3.  **Estructuración (Ground):** El usuario trabaja el documento.
    - _Acción:_ Escribe, usa el LLM para resumir secciones, organiza en jerarquía.
4.  **Extracción (Steps):** De dentro del documento, se generan tareas.
    - _Acción:_ "Crear tarea" desde el contexto del doc. La tarea hereda título/descripción.
5.  **Ejecución (Steps):** El usuario gestiona las tareas.
    - _Acción:_ Cambiar estado, ver prioridades basadas en fechas límite.

#### 5. Principios de UI/UX

- **UI de Captura:** Pantalla casi vacía. Input central. Sin menús laterales. Un solo botón de acción ("Ground it").
- **UI de Documentación:** Dos paneles. Izquierda: Árbol de proyectos/docs. Derecha: Editor MD con live preview. Minimalista pero potente.
- **UI de Tareas:** Lista simple. Ordenada por fecha/proyeto. Resaltado visual para urgencia.

#### 6. Propuesta de Valor Única (USP)

"Una interfaz para escupir ideas, un espacio para darles sentido, y una mecánica para ejecutarlas, todo en un solo lugar coherente."
