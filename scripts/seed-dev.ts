import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, "utf8");
    const match = raw.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m);
    if (match?.[1]) return match[1];
  }
  throw new Error("DATABASE_URL not found in environment or .env");
}

function assertDevDatabase(url: string) {
  const parsed = new URL(url);
  const allowedHosts = new Set(["localhost", "127.0.0.1", "db", "path-dev-db"]);
  if (!allowedHosts.has(parsed.hostname) || (parsed.port && parsed.port !== "5432")) {
    throw new Error(
      `Refusing to wipe non-dev database (${parsed.hostname}:${parsed.port || "default"})`
    );
  }
}

async function main() {
  const databaseUrl = loadDatabaseUrl();
  assertDevDatabase(databaseUrl);

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter });

  try {
    console.log("Clearing existing dev data...");
    await prisma.$transaction([
      prisma.attachment.deleteMany(),
      prisma.comment.deleteMany(),
      prisma.cardTag.deleteMany(),
      prisma.card.deleteMany(),
      prisma.column.deleteMany(),
      prisma.documentTag.deleteMany(),
      prisma.document.deleteMany(),
      prisma.project.deleteMany(),
      prisma.hazeTag.deleteMany(),
      prisma.haze.deleteMany(),
      prisma.hazeDesk.deleteMany(),
      prisma.tag.deleteMany(),
      prisma.savedView.deleteMany(),
    ]);

    const uploadsDir = process.env.ATTACHMENTS_DIR || path.resolve(process.cwd(), "data/uploads");
    if (fs.existsSync(uploadsDir)) {
      for (const entry of fs.readdirSync(uploadsDir)) {
        fs.rmSync(path.join(uploadsDir, entry), { recursive: true, force: true });
      }
    }

    console.log("Seeding tags...");
    const [tagArch, tagUx, tagBackend, tagIdea, tagUrgent, tagResearch] = await Promise.all([
      prisma.tag.create({ data: { name: "arquitectura", color: "blue" } }),
      prisma.tag.create({ data: { name: "ux", color: "violet" } }),
      prisma.tag.create({ data: { name: "backend", color: "emerald" } }),
      prisma.tag.create({ data: { name: "idea", color: "amber" } }),
      prisma.tag.create({ data: { name: "urgente", color: "rose" } }),
      prisma.tag.create({ data: { name: "investigación", color: "cyan" } }),
    ]);

    console.log("Seeding Summit columns...");
    const colBacklog = await prisma.column.create({
      data: { name: "Backlog", sortOrder: 0, isDone: false },
    });
    const colProgress = await prisma.column.create({
      data: { name: "En curso", sortOrder: 1, isDone: false },
    });
    const colReview = await prisma.column.create({
      data: { name: "En revisión", sortOrder: 2, isDone: false },
    });
    const colDone = await prisma.column.create({
      data: { name: "Hecho", sortOrder: 3, isDone: true },
    });

    console.log("Seeding Ground projects and documents...");
    const projProduct = await prisma.project.create({ data: { name: "Producto Path" } });
    const projTech = await prisma.project.create({ data: { name: "Notas técnicas" } });
    // Groups the UI demo documents (one per capability), separate from the
    // realistic workspace data.
    const projSamples = await prisma.project.create({ data: { name: "Muestras de UI" } });

    // Demo: link previews (bare link + inline link) and the <Subdocs /> component.
    const docVision = await prisma.document.create({
      data: {
        projectId: projProduct.id,
        title: "Visión y arquitectura",
        sortOrder: 0,
        showSubdocs: true,
        contentMdx: [
          "Path conecta tres fases del trabajo intelectual: **Haze** (captura), **Ground** (documentación) y **Summit** (ejecución).",
          "",
          "Referencia oficial del framework (enlace suelto con preview):",
          "",
          "[Next.js Documentation](https://nextjs.org/docs)",
          "",
          "También puedes incluir [enlaces dentro de una frase](https://react.dev) sin mostrar tarjeta debajo.",
          "",
          "<Subdocs />",
        ].join("\n"),
        docTags: {
          create: [{ tagId: tagArch.id }, { tagId: tagUx.id }],
        },
      },
    });

    // Demo: subdoc under "Visión y arquitectura" (numbered list content).
    const docFlow = await prisma.document.create({
      data: {
        projectId: projProduct.id,
        parentId: docVision.id,
        title: "Flujo Haze → Ground → Summit",
        sortOrder: 0,
        contentMdx: [
          "1. Capturar ideas rápidas en **Haze** sin fricción.",
          "2. Madurarlas en **Ground** con estructura jerárquica.",
          "3. Convertir decisiones accionables en tareas de **Summit**.",
        ].join("\n"),
        docTags: { create: [{ tagId: tagUx.id }] },
      },
    });

    // Demo: second subdoc (list + inline code).
    await prisma.document.create({
      data: {
        projectId: projProduct.id,
        parentId: docVision.id,
        title: "Sistema de diseño",
        sortOrder: 1,
        contentMdx: [
          "Paleta monocroma neutra compartida en `light` y `dark`.",
          "",
          "- Tipografía: Geist Sans & Geist Mono",
          "- Iconografía: `lucide-react`",
        ].join("\n"),
        docTags: { create: [{ tagId: tagUx.id }] },
      },
    });

    // Demo: plain checklist doc; also used as source document of a Summit card.
    const docChecklist = await prisma.document.create({
      data: {
        projectId: projTech.id,
        title: "Checklist de release",
        sortOrder: 0,
        contentMdx: [
          "Verificación previa antes de publicar una nueva versión:",
          "",
          "- `npx tsc --noEmit && npm run lint`",
          "- Suite E2E en Playwright",
          "- Smoke check del contenedor Docker",
          "",
          "[Playwright Docs](https://playwright.dev)",
        ].join("\n"),
        docTags: { create: [{ tagId: tagBackend.id }] },
      },
    });

    // Demo: escaped-Markdown banner on open; split review via paste ("Comparar en split").
    await prisma.document.create({
      data: {
        projectId: projSamples.id,
        title: "Markdown escapado (banner y split)",
        sortOrder: 1,
        contentMdx: [
          "\\# Notas importadas con escapes",
          "",
          "Este documento simula contenido pegado o enviado vía MCP con \\*\\*Markdown escapado\\*\\*.",
          "",
          "\\- Punto uno con \\[enlace\\](https://example.com)",
          "\\- Punto dos con \\`código inline\\`",
          "",
          "\\---",
          "",
          "\\| Columna A \\| Columna B \\|",
          "\\| \\--- \\| \\--- \\|",
          "\\| Valor 1 \\| Valor 2 \\|",
        ].join("\n"),
        docTags: { create: [{ tagId: tagResearch.id }] },
      },
    });

    // Demo: editor font scale, code blocks, and GFM (lists, tables, quote).
    await prisma.document.create({
      data: {
        projectId: projSamples.id,
        title: "Tipografía y bloques de código",
        sortOrder: 0,
        contentMdx: [
          "Documento de prueba para evaluar el tamaño de fuente del editor y de los bloques de código (Ajustes → tamaño de fuente, 12–24 px).",
          "",
          "## Párrafos y énfasis",
          "",
          "Texto normal con **negrita**, *cursiva*, `código inline` y un [enlace externo](https://example.com).",
          "",
          "> Cita en bloque para comprobar el interlineado del contenido renderizado.",
          "",
          "## Listas",
          "",
          "1. Primer elemento ordenado",
          "2. Segundo con `inline`",
          "3. Tercero",
          "",
          "- Viñeta sin orden",
          "- Otra viñeta con **énfasis**",
          "",
          "## Bloques de código",
          "",
          "```ts",
          "function greet(name: string): string {",
          "  return `Hola, ${name}`;",
          "}",
          "```",
          "",
          "```bash",
          "npx tsc --noEmit && npm run lint",
          "```",
          "",
          "## Tabla",
          "",
          "| Columna A | Columna B |",
          "| --- | --- |",
          "| Valor 1 | Valor 2 |",
          "",
          "---",
          "",
          "Fin de la muestra.",
        ].join("\n"),
        docTags: { create: [{ tagId: tagResearch.id }] },
      },
    });

    console.log("Seeding Summit cards and comments...");
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const devOrigin = (process.env.DEV_ORIGIN ?? "http://localhost:3000").replace(/\/+$/, "");

    // Demo: high-priority card with due date, tags, link previews in the
    // description, and comments.
    const card1 = await prisma.card.create({
      data: {
        columnId: colProgress.id,
        title: "Probar previews de enlaces en los tres editores",
        priority: "high",
        dueDate: new Date(now + 2 * dayMs),
        sortOrder: 0,
        sourceDocumentId: docVision.id,
        descriptionMdx: [
          "Validar modos `off`, `compact` y `rich` desde Ajustes.",
          "",
          `[${devOrigin}/ground?doc=${docFlow.id}](${devOrigin}/ground?doc=${docFlow.id})`,
          "",
          "[MDXEditor](https://mdxeditor.dev)",
        ].join("\n"),
        cardTags: { create: [{ tagId: tagUx.id }, { tagId: tagUrgent.id }] },
        comments: {
          create: [
            { body: "Comprobado en Ground y Haze; falta revisar el modo rich con og:image." },
            { body: "Recordar probar también enlaces internos de Summit y Ground." },
          ],
        },
      },
    });

    // Demo: medium-priority backlog card with a source document.
    const card2 = await prisma.card.create({
      data: {
        columnId: colBacklog.id,
        title: "Definir render de color de tags en Haze y Ground",
        priority: "medium",
        dueDate: new Date(now + 7 * dayMs),
        sortOrder: 0,
        sourceDocumentId: docVision.id,
        descriptionMdx: "Alinear las pastillas de tags de Haze y Ground con Summit.",
        cardTags: { create: [{ tagId: tagUx.id }] },
      },
    });

    // Demo: overdue card (due date in the past).
    await prisma.card.create({
      data: {
        columnId: colBacklog.id,
        title: "Revisar límite de tamaño en adjuntos",
        priority: "low",
        dueDate: new Date(now - 2 * dayMs), // overdue
        sortOrder: 1,
        sourceDocumentId: docChecklist.id,
        descriptionMdx: "Verificar el comportamiento cuando un archivo supera `MAX_ATTACHMENT_SIZE_MB`.",
        cardTags: { create: [{ tagId: tagBackend.id }] },
      },
    });

    // Demo: card in "En revisión" without due date.
    await prisma.card.create({
      data: {
        columnId: colReview.id,
        title: "Auditar accesibilidad de modales con teclado",
        priority: "medium",
        sortOrder: 0,
        descriptionMdx: "Comprobar `Esc`, focus trap y `focus-visible` en diálogos y popovers.",
        cardTags: { create: [{ tagId: tagUx.id }, { tagId: tagResearch.id }] },
      },
    });

    // Demo: completed card (completedAt) in "Hecho".
    await prisma.card.create({
      data: {
        columnId: colDone.id,
        title: "Configurar export/import en paquete .zip",
        priority: "high",
        sortOrder: 0,
        completedAt: new Date(now - 1 * dayMs),
        descriptionMdx: "Incluye `data.json` v2 y carpeta `attachments/`.",
        cardTags: { create: [{ tagId: tagBackend.id }, { tagId: tagArch.id }] },
      },
    });

    // Demo: archived card for the "Ver archivadas" filter.
    await prisma.card.create({
      data: {
        columnId: colDone.id,
        title: "Tarea archivada de ejemplo",
        sortOrder: 1,
        completedAt: new Date(now - 10 * dayMs),
        archivedAt: new Date(now - 5 * dayMs),
        descriptionMdx: "Card archivada para probar el filtro «Ver archivadas».",
      },
    });

    // Demo: <Task /> embeds and Summit deep links inside a Ground document.
    await prisma.document.create({
      data: {
        projectId: projProduct.id,
        title: "Roadmap Q1",
        sortOrder: 1,
        contentMdx: [
          "Hitos principales del trimestre:",
          "",
          `<Task cardId="${card1.id}" />`,
          "",
          `<Task cardId="${card2.id}" />`,
          "",
          "Enlace profundo a la card en curso:",
          "",
          `[${devOrigin}/summit/card/${card1.id}](${devOrigin}/summit/card/${card1.id})`,
        ].join("\n"),
        docTags: { create: [{ tagId: tagArch.id }] },
      },
    });

    console.log("Seeding Haze desks & items...");
    const [desk1, desk2, desk3] = await Promise.all([
      prisma.hazeDesk.create({ data: { order: 0 } }),
      prisma.hazeDesk.create({ data: { order: 1, name: "Producto / UX" } }),
      prisma.hazeDesk.create({ data: { order: 2, name: "Archivo rápido" } }),
    ]);

    // Desk 1 (default): curated items covering bare links, previews, lists
    // and deep links.
    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: [
          "Idea: permitir arrastrar enlaces desde el navegador directamente al editor de Haze.",
          "",
          "[MDXEditor](https://mdxeditor.dev)",
        ].join("\n"),
        hazeTags: { create: [{ tagId: tagIdea.id }, { tagId: tagUx.id }] },
      },
    });

    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx:
          "Explorar atajos de teclado para mover cards entre columnas en Summit sin usar ratón (P5).",
        hazeTags: { create: [{ tagId: tagIdea.id }, { tagId: tagResearch.id }] },
      },
    });

    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: [
          "Nota rápida sobre caché de previews:",
          "",
          "- TTL de 24h en memoria para enlaces externos.",
          "- Resolución en vivo para enlaces internos de Path.",
        ].join("\n"),
        hazeTags: { create: [{ tagId: tagBackend.id }, { tagId: tagArch.id }] },
      },
    });

    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: `Revisar el documento de visión antes de la próxima iteración:\n\n[${devOrigin}/ground?doc=${docVision.id}](${devOrigin}/ground?doc=${docVision.id})`,
        hazeTags: { create: [{ tagId: tagUrgent.id }] },
      },
    });

    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: "https://nextjs.org/docs",
        linkPreview: {
          url: "https://nextjs.org/docs",
          domain: "nextjs.org",
          title: "Next.js Documentation — App Router & Server Components",
          description:
            "Learn how to build full-stack web applications with the latest Next.js features.",
        },
        hazeTags: { create: [{ tagId: tagArch.id }] },
      },
    });

    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: "https://example.com/articles/calm-software-interfaces",
        linkPreview: {
          url: "https://example.com/articles/calm-software-interfaces",
          domain: "example.com",
          title: "Designing calm interfaces for focused intellectual work",
          description:
            "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt.",
        },
      },
    });

    // Demo: Haze editor container font scale (theme.md §5).
    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: [
          "# Muestra: editor de Haze (escala de fuente)",
          "",
          "Párrafo de prueba para evaluar el editor de Haze a distintos tamaños de fuente.",
          "",
          "> Cita en bloque para ver el espaciado escalado.",
          "",
          "Enlace suelto con preview:",
          "",
          "[MDXEditor](https://mdxeditor.dev)",
        ].join("\n"),
        hazeTags: { create: [{ tagId: tagUx.id }] },
      },
    });

    await prisma.haze.create({
      data: {
        deskId: desk1.id,
        contentMdx: [
          "Lorem ipsum — notas de arquitectura",
          "",
          "1. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
          "2. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
          "3. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
          "4. Duis aute irure dolor in reprehenderit in voluptate velit esse.",
          "5. Excepteur sint occaecat cupidatat non proident, sunt in culpa.",
        ].join("\n"),
        hazeTags: { create: [{ tagId: tagResearch.id }] },
      },
    });

    const seedNow = Date.now();
    const hoursAgo = (h: number) => new Date(seedNow - h * 3600 * 1000);
    // Desk 2 ("Producto / UX"): volume and variety (notes, checklists, links,
    // previews) with staggered timestamps.
    const extraHazes: {
      contentMdx: string;
      tagIds?: string[];
      hoursBack: number;
      linkPreview?: {
        url: string;
        domain: string;
        title?: string;
        description?: string;
      };
    }[] = [
      {
        contentMdx: "Lorem ipsum dolor sit amet",
        tagIds: [tagIdea.id],
        hoursBack: 0.5,
      },
      {
        contentMdx: "Consectetur adipiscing elit",
        tagIds: [tagBackend.id, tagIdea.id],
        hoursBack: 1.2,
      },
      {
        contentMdx: "Sed do eiusmod tempor\nIncididunt ut labore",
        hoursBack: 2,
      },
      {
        contentMdx: [
          "Checklist lorem ipsum:",
          "- Ut enim ad minim veniam",
          "- Quis nostrud exercitation ullamco",
          "- Laboris nisi ut aliquip ex ea commodo",
        ].join("\n"),
        tagIds: [tagUrgent.id],
        hoursBack: 3.5,
      },
      {
        contentMdx: "https://example.com/guides/local-first-notes",
        hoursBack: 5,
        linkPreview: {
          url: "https://example.com/guides/local-first-notes",
          domain: "example.com",
          title: "Local-first note taking and Markdown portability",
          description: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
        },
      },
      {
        contentMdx:
          "Revisar si el `ResizeObserver` en Overview recalcula bien cuando cambia el ancho de la ventana sin disparar re-renders en bucle.",
        tagIds: [tagUx.id, tagArch.id],
        hoursBack: 8,
      },
      {
        contentMdx:
          "Probar `font-variant-numeric: tabular-nums` también en los contadores de tarjetas de Summit.",
        tagIds: [tagUx.id],
        hoursBack: 12,
      },
      {
        contentMdx: "https://example.com/resources/design-tokens",
        hoursBack: 18,
      },
      {
        contentMdx: [
          "Checklist antes de release:",
          "- Verificar migraciones Prisma en Docker limpio",
          "- Revisar smoke check /api/health",
          "- Confirmar que seed-dev arranca sin errores",
        ].join("\n"),
        tagIds: [tagUrgent.id, tagBackend.id],
        hoursBack: 26,
      },
      {
        contentMdx: "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore.",
        hoursBack: 32,
      },
      {
        contentMdx: [
          "Comparativa de embeddings locales en CPU",
          "Modelo multilingüe cuantizado (INT8) con baja latencia en CPU sin GPU.",
          "Útil para sugerencia de tags 100 % local.",
        ].join("\n"),
        tagIds: [tagResearch.id, tagBackend.id, tagArch.id],
        hoursBack: 48,
      },
      {
        contentMdx: "https://news.ycombinator.com/item?id=42000001",
        tagIds: [tagResearch.id],
        hoursBack: 64,
        linkPreview: {
          url: "https://news.ycombinator.com/item?id=42000001",
          domain: "news.ycombinator.com",
          title: "Local-first software and SQLite/Postgres sync patterns",
          description: "Discussion on pragmatic single-user architectures without cloud lock-in.",
        },
      },
      {
        contentMdx: "Recordatorio: exportar backup semanal de Ground en .zip.",
        tagIds: [tagUrgent.id],
        hoursBack: 80,
      },
      {
        contentMdx: [
          "Notas rápidas de lectura — Diseño de interfaces tranquilas:",
          "Menos bordes duros, menos texto repetido en tarjetas y jerarquía clara entre contenido primario y metadatos secundarios.",
        ].join("\n"),
        tagIds: [tagUx.id, tagIdea.id],
        hoursBack: 110,
      },
      {
        contentMdx: "Excepteur sint occaecat cupidatat non proident.",
        hoursBack: 140,
      },
      {
        contentMdx: "https://github.com/mdx-editor/editor",
        tagIds: [tagArch.id],
        hoursBack: 190,
        linkPreview: {
          url: "https://github.com/mdx-editor/editor",
          domain: "github.com",
          title: "mdx-editor/editor: Rich text editor for Markdown & MDX",
          description: "A React component that allows users to author markdown documents naturally.",
        },
      },
      {
        contentMdx: "Sunt in culpa qui officia deserunt mollit anim id est laborum.",
        tagIds: [tagIdea.id],
        hoursBack: 220,
      },
      {
        contentMdx: [
          "Reflexión sobre flujo Haze → Ground → Summit:",
          "Haze tiene que sentirse como un escritorio ligero donde tiras notas sin pensar; Ground es donde cristalizan en documentos estructurados y Summit donde se ejecutan.",
        ].join("\n"),
        tagIds: [tagArch.id, tagUx.id, tagIdea.id],
        hoursBack: 260,
      },
    ];

    for (const item of extraHazes) {
      await prisma.haze.create({
        data: {
          deskId: desk2.id,
          contentMdx: item.contentMdx,
          createdAt: hoursAgo(item.hoursBack),
          updatedAt: hoursAgo(item.hoursBack),
          ...(item.linkPreview ? { linkPreview: item.linkPreview } : {}),
          ...(item.tagIds?.length
            ? { hazeTags: { create: item.tagIds.map((tagId) => ({ tagId })) } }
            : {}),
        },
      });
    }

    // Desk 3 ("Archivo rápido"): lorem-ipsum filler for density and scrolling.
    const loremHazes: { contentMdx: string; tagIds: string[]; hoursBack: number }[] = [
      { contentMdx: "Lorem ipsum dolor", tagIds: [tagIdea.id], hoursBack: 270 },
      { contentMdx: "Consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.", tagIds: [tagUx.id, tagArch.id], hoursBack: 280 },
      { contentMdx: "Ut enim ad minim veniam\n- Quis nostrud exercitation\n- Ullamco laboris nisi\n- Aliquip ex ea commodo", tagIds: [tagBackend.id], hoursBack: 290 },
      { contentMdx: "Duis aute irure dolor in reprehenderit", tagIds: [], hoursBack: 300 },
      { contentMdx: "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.", tagIds: [tagResearch.id, tagUrgent.id], hoursBack: 310 },
      { contentMdx: "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.", tagIds: [tagArch.id], hoursBack: 320 },
      { contentMdx: "Nemo enim ipsam voluptatem", tagIds: [tagIdea.id, tagUx.id], hoursBack: 330 },
      { contentMdx: "Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet, consectetur, adipisci velit.\nSed quia non numquam eius modi tempora incidunt ut labore et dolore magnam aliquam quaerat voluptatem.", tagIds: [tagResearch.id], hoursBack: 340 },
      { contentMdx: "Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis suscipit laboriosam.", tagIds: [], hoursBack: 350 },
      { contentMdx: "Quis autem vel eum iure reprehenderit", tagIds: [tagUrgent.id], hoursBack: 360 },
      { contentMdx: "At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti.\n\nQuos dolores et quas molestias excepturi sint occaecati cupiditate non provident.", tagIds: [tagBackend.id, tagArch.id], hoursBack: 370 },
      { contentMdx: "Similique sunt in culpa", tagIds: [tagUx.id], hoursBack: 380 },
      { contentMdx: "Et harum quidem rerum facilis est et expedita distinctio. Nam libero tempore, cum soluta nobis est eligendi optio.", tagIds: [tagIdea.id, tagResearch.id], hoursBack: 390 },
      { contentMdx: "Temporibus autem quibusdam\n1. Aut officiis debitis\n2. Rerum necessitatibus\n3. Saepe eveniet ut et voluptates", tagIds: [tagUrgent.id, tagBackend.id], hoursBack: 400 },
      { contentMdx: "Itaque earum rerum hic tenetur a sapiente delectus", tagIds: [], hoursBack: 410 },
      { contentMdx: "Maecenas faucibus mollis interdum. Cras justo odio, dapibus ac facilisis in, egestas eget quam.", tagIds: [tagArch.id, tagUx.id, tagIdea.id], hoursBack: 420 },
      { contentMdx: "Donec id elit non mi porta gravida at eget metus.", tagIds: [tagResearch.id], hoursBack: 430 },
      { contentMdx: "Vivamus sagittis lacus vel augue laoreet rutrum faucibus dolor auctor.\nInteger posuere erat a ante venenatis dapibus posuere velit aliquet.", tagIds: [tagBackend.id], hoursBack: 440 },
      { contentMdx: "Nullam quis risus eget urna mollis ornare", tagIds: [tagIdea.id], hoursBack: 450 },
      { contentMdx: "Praesent commodo cursus magna, vel scelerisque nisl consectetur et. Fusce dapibus, tellus ac cursus commodo, tortor mauris condimentum nibh.", tagIds: [tagUx.id, tagUrgent.id], hoursBack: 460 },
    ];

    for (const item of loremHazes) {
      await prisma.haze.create({
        data: {
          deskId: desk3.id,
          contentMdx: item.contentMdx,
          createdAt: hoursAgo(item.hoursBack),
          updatedAt: hoursAgo(item.hoursBack),
          ...(item.tagIds.length
            ? { hazeTags: { create: item.tagIds.map((tagId) => ({ tagId })) } }
            : {}),
        },
      });
    }

    console.log("Seeding Summit saved views...");
    await prisma.savedView.createMany({
      data: [
        { name: "Prioridad alta", criteria: { priorities: ["high"] } },
        { name: "Con fecha límite", criteria: { hasDueDate: true } },
      ],
    });

    console.log("Dev database seeded successfully.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
