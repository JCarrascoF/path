# Path — Migración de App + Contenido

**Objetivo:** Definir el primer flujo para exportar e importar la aplicación junto con su contenido entre entornos o máquinas.

**Alcance:** cross-sub-app (infraestructura). Vive en `docs/product/` porque no le pertenece a una sub-app (ver `functional.md §1`). Complementa [`release-pipeline.md`](release-pipeline.md), que define el despliegue de la aplicación.

El flujo de migración debe permitir generar una exportación verificable y restaurarla en un destino, protegiendo los datos existentes frente a sobrescrituras accidentales. Los detalles de empaquetado, transporte y garantías concretas se definirán como parte de la especificación del flujo.

La implementación actual usa una variante sin acceso a un registry remoto —transporta la imagen de la aplicación junto con el dump de la base de datos—. Su diseño y sus decisiones pendientes de iteración están registrados en [`ideas.md`](ideas.md#variante-offline-de-migración).
