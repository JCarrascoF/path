Finalidades:

- captura extra rápida y ágil de conceptos/ideas/notas
- revisión rápida y organización de estos conceptos rápidos
- paso de haze -> ground. Es decir, empezar a darle un sentido a la idea.

Detalles de diseño

Los hazes, cada una de las cards, de cara a hacerlas cómodas a la vista, tendrán un straight-rounded edge
Modo light y dark (siguiendo los mismos principios y paleta que en ground. La idea es tener una paleta light/dark que se comparta en toda la app, para ser consistentes)

Para todo ello se contará con 2 vistas.

Capture

La finalidad de esta vista es eso, captura extra rápida. Se le puede añadir detalle si se quiere/necesita, pero el objetivo no es definir muchísimo el "haze", sino captura rápida

Cómo se consigue la captura rápida?
Según se abra la app, esta será la vista que se abra. Aparece la vista con greyed out el fondo y un "haze" en el centro con el input text pre-seleccionado para directamente escribir.
El input de text será también WYSIWYG, pero no se permitirá hacer mucho fantasía, la idea es simplificar al mínimo indispensable el input para que sea simple y rápido
Se podrá abrir, si el user quiere, a full width-heigh el haze. En la esquina superior derecha aparecerá un icono/botón que permite togglear entre fullscreen (no el del navegador sino que el haze ocupe toda la pantalla de la ventana/web) y default view/vista normal
El contenido creciente del haze hará que el texto escrito vaya auto-scrolleando hacia arriba, para tener lo más reciente en la parte inferior del haze (por si se quiere ver algo que se ha escrito anteriormente)
En la parte inferior de la card:

- A la izda, aparecerá un botón tags. Este botón permitirá añadir tags al haze. Click en el botón hará que se abra en esa posición un input (dentro del botón, que se extenderá un poco a lo ancho) en el que se pondrá el foco y el input text. Al escribir en ese campo, se realizará un fuzzy search de todos los tags de la DB. Se mostraran los resultados (4 a la vista, scrilleable) del fuzzy search. En primera posición de esa lista, si ya existe un tag tal y como aparece escrito, aparecerá pre-seleccionado. Si no existe tal y como está escrito, aparecerá la opción "Create "blabalba" tag". Esta opción no será la preseleccionada. Siempre se tendrá preseleccionada la opción que más se parezca a lo que ha introducido el usuario. Si no hay resultados, aparecerá preseleccionada la opción de crear ese nuevo tag. Cuando el usuario va seleccionando, se va haciendo check de los tags. Se pueden marcar/desmarcar repitiendo clicks en ellos. Una vez se pincha fuera de ese input, se pasan a mostrar cada uno de los tags seleccionados, como botones, colocados en horizontal, a la derecha del botón de tag, que siempre se podrá seguir pulsando para añadir/quitar. Si se quieren borrar tags, al pasar el ratón sobre cada una de las pills de un tag, aparecerá el alt text de "delete", para que el usuario al hacer click, lo borre directamente de ese haze

- A la derecha, estará la opción que permite mandar directamente ese haze a Ground. Habrá un botón (el más ala dcha, el más accesible) que sea "Add to Ground project". Ese botón mostrará (como se hamostrado en el input de tags) un input text en el que el usuario escribe y se hace fuzzy search de los proyectos existentes en ground. Solo se podrá seleccionar uno. Del mismo modo que con los tags, se mostrará la opción "Create "blabalbal" project". Si el usuario pulsa ese botón, se creará el proyecto en Ground y, sin interacción extra, se creará un documento con el contenido y tags de ese haze en el proyecto seleccionado. En caso de que el usuario seleccione otro proyecto (ya existente), pasará lo mismo. Nuevo documento en ese proyecto

Overview
Aspecto:
Todos los hazes ocupando toda la pantalla. Todos tienen el mismo tamaño (por definir), para que todos tengan la misma "importancia". Se muestran lso hazes con sus tags abajo a la izda (no se pueden añadir desde esta vista), un checkbox en la esquina superior izda, el botón de pantalla completa en la esquina superior dcha y el botón de "ground" que será para mandar el haze a ground (mismo comportamiento descrito anteriormente)
Vista scrolleable con una barra sticky superior que será en la que se muestran y configuran los filtros para filtrar de entre todos los hazes.

Filtros:

- texto: un input text que realiza un fuzzy search sobre los hazes y va actualizando la vista en función de los resultados (si esto es muy costoso, lo hacemos como con los tags y proyectos, un listado que salga debajo del input field)
- tags. Búsqueda (como descrita antes, pero sin poder crear tags) y con los tags seleccionables con 3 interacciones que rotan: non-selected - selected - excluded
- date presentará 3 "botones"
- quickfilter "Last 24h"
- quickfilter "last 7 days"
- botón con un icono de calendario que abrira un datepicker para elegir fecha de inicio/fin

Esta vista pretende presentar 2 herramientas sobre los hazes:

edición de haze existente

- Esto funcionará abriendo la vista de captura, con el hace seleccionado y la info del mismo ya cargada (tags y contenido). Será la misma vista

actuación en batch

- Al seleccionar varios hazes (click en los checkboxes de la esquina sup-izda) se mostrará una barra por debajo de la topbar que será la que muestra las operaciones. Estas son las operaciones y el aspecto en esa bar:

izda del todo, se mostrarán todos los tags que tengan los hazes seleccionados. Un OR y no un AND. Para no llenar toda la barra, mostraremos 4-5 en listado horizontal y un botón a la izda del todo, botón tags (igual que en la vista de creación/edición)
A la derecha de toda esa parte de tags, se mostrará un botón "merge" que convertira todos los hazes en un solo haze. Revisar si puede ser interesante (o no) que al hacer merge se ponga una horizontal line entre los contenidos de cada haze. Respecto a los tags, se aplicarán todos los tags de los hazes padres (sin repetir, obviamente, no se puede tener un mismo tag varias veces asociado a iun haze)

A la derecha del todo de la barra, aparecerá el botón Ground, que hará lo mismo que se ha explicado anteriormente. Mandar (siguiendo la definición de comportamiento hecha) a Ground esos haze.
