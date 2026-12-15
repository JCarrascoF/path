# Flujo de definición, especificación e implementación

## Propósito

Convertir entradas libres —ideas, conceptos, observaciones o instrucciones— en un contrato funcional y técnico completo, aprobado y comprobable; después implementar únicamente ese contrato.

## Principios

- **La documentación de trabajo describe el estado vigente.** No conservar snapshots, changelogs, decisiones supersedidas ni registros de cierres en los documentos canónicos. Git conserva las versiones anteriores.
- **La entrada del usuario no es todavía una spec.** No asumir que cada frase prescribe una solución ni completar ambigüedades silenciosamente.
- **Una capacidad tiene una definición vigente.** Si cambia, actualizar su documentación y spec existentes. Crear una spec solo para una capacidad nueva, no para un ticket, corrección o tanda temporal de trabajo.
- **Fuentes de verdad:** `functional.md` define decisiones de producto y comportamiento de alto nivel; `technical.md` define arquitectura y contratos técnicos; la spec define el contrato de aceptación completo y comprobable de la capacidad. Evitar copias divergentes: referenciar la spec para el detalle.
- **Definir e implementar son autorizaciones distintas.** La aprobación de una spec no autoriza a escribir código.

## Etapas

### 0. Recibir la entrada

La fuente puede ser una conversación, nota de revisión, issue, `TOREVIEW.md` o una idea de [`ideas.md`](ideas.md). Tratarla como material de entrada, no como documentación canónica. No crear todavía una spec ni cambiar código. Una idea aceptada sale de `ideas.md` y se registra en la sección *Pendiente de especificar* de [`PLAN.md`](PLAN.md); una idea rechazada o no revisada se queda en `ideas.md` y no se planifica.

Si la entrada se acepta pero **no se va a definir ni implementar ahora**, se registra en la sección *Pendiente de especificar* de [`PLAN.md`](PLAN.md) con los documentos que la enmarcan y el próximo paso; ahí espera sin convertirse en spec. Esa sección es la entrada formal al flujo para trabajo diferido, no una autorización para implementarlo.

### 1. Extraer y refinar la intención

Descomponer la entrada en afirmaciones y clasificarlas como:

- problema u objetivo del usuario;
- comportamiento solicitado;
- propuesta de solución (no asumir que es obligatoria);
- restricción o invariante;
- ejemplo, excepción o pregunta pendiente.

Preparar una síntesis breve que distinga hechos, intención, propuestas e inferencias. Comprobar que **cada punto de entrada** se resolverá como requisito, exclusión explícita o pregunta. Este mapa de cobertura es material de trabajo para la revisión; no se conserva como histórico después de transcribir la definición acordada.

### 2. Resolver decisiones y modelar el comportamiento

Para cada capacidad afectada, concretar según corresponda:

- actor, contexto, precondiciones y disparador;
- flujo principal y resultados observables;
- flujos alternativos, errores, cancelación y recuperación;
- datos que cambian, persistencia, efectos secundarios y límites;
- estados vacíos, carga, accesibilidad, teclado y dispositivos/ventanas relevantes;
- qué se excluye y cuál es el default aceptado.

No usar términos subjetivos sin criterio verificable. Si hay varias interpretaciones, presentar opciones y una recomendación; pedir decisión cuando cambie el resultado de producto. Etiquetar las inferencias y no elevarlas a requisito sin aprobación. Si una incertidumbre técnica puede cambiar el alcance o la solución, investigarla mediante una prueba acotada o exponer las alternativas antes de cerrar la definición.

### 3. Comprobar el contexto actual

Inspeccionar solo los documentos, código y tests necesarios para localizar la capacidad propietaria y detectar restricciones, dependencias y contradicciones. Identificar si el cambio afecta a una o varias capacidades, cruza el límite de una sub-app o introduce tokens, primitivas UI o patrones transversales (en cuyo caso se ubican en `docs/product/`, p. ej. `product/technical.md` y [`product/spec/design-system.md`](product/spec/design-system.md)). No duplicar una capacidad bajo un nombre nuevo ni ampliar el alcance sin autorización.

### 4. Actualizar las definiciones vigentes

- Comportamiento/producto de una sub-app → `docs/<sub-app>/functional.md`.
- Comportamiento transversal → `docs/product/functional.md`.
- Arquitectura o contrato técnico → `docs/<sub-app>/technical.md` o `docs/product/technical.md`.

Escribir solo decisiones vigentes y necesarias. Si una regla detallada pertenece a una capacidad, el documento funcional debe enlazar a su spec en lugar de mantener una segunda versión extensa de la misma regla.

### 5. Escribir o actualizar la spec de capacidad

Ubicación: `docs/<sub-app>/spec/<capacidad>.md` o `docs/product/spec/<capacidad>.md` para comportamiento transversal. Usar un nombre estable, conciso y en `kebab-case`; nombrar la capacidad, no la fase de trabajo (`polish`, `fix`, `v2`, etc.). Organizar por límites de comportamiento que puedan definirse y probarse independientemente, no por commits o componentes internos.

La spec describe **todo el contrato vigente de su capacidad**, no solo el delta de una solicitud. Si la capacidad ya tiene spec, actualizar esa misma spec. Si el cambio combina capacidades independientes, separar las specs y definir sus dependencias y tests sin duplicar reglas.

Formato requerido:

- `R#` — comportamiento o invariante que debe cumplirse.
- `X#` — comportamiento explícitamente fuera de alcance o no soportado.
- `T#` — criterio de aceptación verificable. Numeración local a la spec.

Cada punto de entrada debe poder rastrearse a `R#`, `X#` o una decisión resuelta. Cada `R#` observable debe citar al menos un `T#` que lo verifica (inline o en una matriz breve); los aspectos que no puedan probarse por E2E deben tener un método de verificación explícito. Un `T#` E2E corresponde exactamente a un test Playwright y cada spec tiene un único archivo E2E asociado. No incluir decisiones antiguas, notas de supersesión ni registros de implementación: cambiar el contrato en el sitio y dejar la evolución a Git.

### 6. Puerta de preparación y aprobación

Una definición está lista solo si:

- todos los puntos de entrada tienen resolución y no quedan decisiones de producto abiertas;
- los defaults e inferencias que afectan al comportamiento están aprobados;
- los flujos principales, alternativos y de fallo relevantes tienen resultados definidos;
- los límites entre capacidades y las dependencias están claros;
- la decisión técnica evita decisiones de arquitectura pendientes durante la implementación;
- requisitos, exclusiones y tests son concretos, completos y mutuamente consistentes;
- documentos funcionales, técnicos y spec concuerdan;
- los paths de spec y test, y el impacto esperado, son claros.

Presentar al usuario la síntesis de alcance, decisiones, exclusiones, dudas técnicas resueltas y cobertura de requisitos. Solo tras su aprobación, poner `status: defined` en el frontmatter y añadir la spec a `docs/PLAN.md`. Lo que se decida no cubrir en esta spec se registra en la sección *Pendiente de especificar* de `docs/PLAN.md`, no en notas sueltas. Cerrar la etapa de definición y esperar una solicitud explícita en una nueva sesión para implementar.

### 7. Autorizar y planificar la implementación

La implementación requiere una petición explícita posterior a la definición. Antes del primer cambio de código:

1. confirmar que la spec sigue en `defined` y que sus dependencias están definidas;
2. crear una rama para esa capacidad (`feat/<scope>`, `fix/<scope>` o `docs/<scope>` según corresponda; una spec `in-progress` por rama);
3. crear `PLAN.md` raíz con unidades concretas y verificables (lo que se decida diferir va a la sección *Pendiente de especificar* de `docs/PLAN.md`);
4. cambiar el estado de la spec a `in-progress` y comenzar la implementación.

Cada unidad implementa los `R#` sin violar los `X#`. Mantener tests y definiciones alineados mientras se cambia el comportamiento. Si aparece una decisión de producto no definida o se amplía el alcance, detener la implementación afectada, actualizar y volver a aprobar la spec antes de proceder.

### 8. Verificar y cerrar

Ejecutar los tests de aceptación y las regresiones afectadas; ejecutar la suite acordada por el repo. Playwright puede reiniciar la base de datos de desarrollo: confirmar el entorno y proteger los datos antes de ejecutarlo. No declarar checks que no se hayan ejecutado.

Antes del cierre, comprobar que el código, tests y documentos describen el mismo comportamiento vigente. Cuando todo pase, cambiar la spec a `status: done`, quitarla de la lista activa de `docs/PLAN.md` y retirar el `PLAN.md` raíz. La spec permanece como definición actual; no se guarda un informe de cierre ni una copia de la definición anterior.

Criterio de salida del cierre:

- todos los `T#` de la spec en verde, sin `test.fixme`;
- `docs/PLAN.md` sin la fila de la spec y sin `PLAN.md` en la raíz;
- `functional.md`, `technical.md` y la spec describen el mismo comportamiento;
- suite completa ejecutada (`npm test`); si se limita, justificar qué se omitió y por qué;
- la sección *Pendiente de especificar* de `docs/PLAN.md` refleja lo que se difiere al cerrar (nada pendiente queda solo en la conversación).

## Estados y registro de trabajo

La spec es la fuente de su estado actual:

- `draft` — en refinamiento; no implementable.
- `defined` — aprobada, completa y lista para implementar.
- `in-progress` — implementación autorizada y en curso.
- `done` — implementación y verificaciones conformes; todos los `T#` de la spec están en verde (un `test.fixme` cuenta como pendiente) y la spec sigue definiendo el comportamiento actual.

Si cambia una capacidad `done`, actualizar su spec vigente y reabrir el trabajo; no crear una versión histórica paralela. El estado se lee del frontmatter de la spec. `docs/PLAN.md` tiene dos secciones: *Specs activas* (referencias a specs `draft`/`defined`/`in-progress`) y *Pendiente de especificar* (trabajo aceptado sin spec); ninguna admite fechas, logs ni entradas `done`. `PLAN.md` en la raíz contiene solo el plan temporal de implementación.

Una spec con requisitos pendientes no puede estar `done`: permanece en `in-progress`, declara el pendiente en su sección `## Pendiente` y consta en `docs/PLAN.md`. Un requisito que no se va a implementar se elimina de la spec; si hay que conservarlo, se traslada a la sección *Pendiente de especificar* de `docs/PLAN.md` (nunca se deja en una spec `done`). Al revés: cuando una entrada de esa sección pasa a spec, se borra de ahí y se enlaza la spec.

## Dónde vive cada cosa

Cuatro sitios, cada uno con un grado distinto de compromiso. No se solapan:

| Sitio | Qué contiene | Compromiso | Transición de salida |
|---|---|---|---|
| [`ideas.md`](ideas.md) | Ideas sin evaluar | Ninguno; no se planifican | Se acepta → pasa a *Pendiente de especificar* |
| `PLAN.md` — *Pendiente de especificar* | Trabajo aceptado **sin spec**: qué, documentos que lo enmarcan y próximo paso | Aceptado, sin definir | Se escribe la spec → pasa a *Specs activas* |
| `PLAN.md` — *Specs activas* | Specs `draft`/`defined`/`in-progress` que existen en el árbol | Definido/aprobado | Se cierra → sale del registro |
| `## Pendiente` de una spec | Requisitos pendientes de una capacidad que **ya tiene spec** | Aprobado y en curso | Se implementa (desaparece del bloque) o se traslada a *Pendiente de especificar* |

Regla de desambiguación: si la capacidad tiene spec, su pendiente va en la spec; si no la tiene, va en *Pendiente de especificar*. `PLAN.md` en la raíz (plan de sesión, temporal) no es ninguno de estos cuatro registros y se borra al cerrar.

## Escalado

El flujo de refinamiento, aprobación, actualización de la spec y alineación documental se aplica a cualquier cambio de comportamiento. Para un cambio de código que solo corrige una desviación respecto al contrato actual, no se inventa una capacidad ni se crea una spec nueva: ajustar el código y los tests pertinentes. Si la corrección requiere cambiar el comportamiento esperado, volver a las etapas 1–6.
