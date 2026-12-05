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
      prisma.tag.create({ data: { name: "ux", color: "purple" } }),
      prisma.tag.create({ data: { name: "backend", color: "emerald" } }),
      prisma.tag.create({ data: { name: "idea", color: "amber" } }),
      prisma.tag.create({ data: { name: "urgente", color: "red" } }),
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

    await prisma.document.create({
      data: {
        projectId: projTech.id,
        title: "Ejemplo: Markdown escapado (revisar)",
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

    console.log("Seeding Summit cards and comments...");
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const devOrigin = (process.env.DEV_ORIGIN ?? "http://localhost:3000").replace(/\/+$/, "");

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

    // Embed <Task /> and internal card deep link in Ground documents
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

    console.log("Seeding Haze items...");
    await prisma.haze.create({
      data: {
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
        contentMdx:
          "Explorar atajos de teclado para mover cards entre columnas en Summit sin usar ratón (P5).",
        hazeTags: { create: [{ tagId: tagIdea.id }, { tagId: tagResearch.id }] },
      },
    });

    await prisma.haze.create({
      data: {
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
        contentMdx: `Revisar el documento de visión antes de la próxima iteración:\n\n[${devOrigin}/ground?doc=${docVision.id}](${devOrigin}/ground?doc=${docVision.id})`,
        hazeTags: { create: [{ tagId: tagUrgent.id }] },
      },
    });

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
