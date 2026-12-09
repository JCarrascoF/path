import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ensureDefaultDesk } from "@/lib/hazeDesks";

export const EXPORT_SCHEMA_VERSION = 1 as const;
export const EXPORT_ZIP_SCHEMA_VERSION = 2 as const;

export type ExportPriority = "low" | "medium" | "high";

export interface ExportProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportDocument {
  id: string;
  title: string;
  contentMdx: string;
  parentId: string | null;
  projectId: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExportHaze {
  id: string;
  contentMdx: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportTag {
  id: string;
  name: string;
  color: string | null;
  createdAt: string;
}

export interface ExportHazeTag {
  hazeId: string;
  tagId: string;
}

export interface ExportDocumentTag {
  docId: string;
  tagId: string;
}

export interface ExportColumn {
  id: string;
  name: string;
  sortOrder: number;
  isDone: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportCard {
  id: string;
  title: string;
  descriptionMdx: string;
  priority: ExportPriority | null;
  dueDate: string | null;
  sortOrder: number;
  completedAt: string | null;
  archivedAt: string | null;
  columnId: string;
  sourceDocumentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExportCardTag {
  cardId: string;
  tagId: string;
}

export interface ExportComment {
  id: string;
  body: string;
  cardId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportSavedView {
  id: string;
  name: string;
  criteria: unknown;
  createdAt: string;
  updatedAt: string;
}

export interface ExportAttachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  storageKey: string;
  hazeId: string | null;
  documentId: string | null;
  cardId: string | null;
  createdAt: string;
}

export interface ExportDataCollections {
  projects: ExportProject[];
  documents: ExportDocument[];
  hazes: ExportHaze[];
  tags: ExportTag[];
  hazeTags: ExportHazeTag[];
  documentTags: ExportDocumentTag[];
  columns: ExportColumn[];
  cards: ExportCard[];
  cardTags: ExportCardTag[];
  comments: ExportComment[];
  savedViews: ExportSavedView[];
  attachments?: ExportAttachment[];
}

export interface PathExportPayload {
  schemaVersion: typeof EXPORT_SCHEMA_VERSION | typeof EXPORT_ZIP_SCHEMA_VERSION;
  exportedAt: string;
  appVersion: string;
  data: ExportDataCollections;
}

export type EntityKey = keyof ExportDataCollections;

export type EntityCounts = Record<EntityKey, number>;

export interface ImportSummary {
  created: EntityCounts;
  skipped: EntityCounts;
}

export class ImportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportValidationError";
  }
}

const ENTITY_KEYS: EntityKey[] = [
  "projects",
  "documents",
  "hazes",
  "tags",
  "hazeTags",
  "documentTags",
  "columns",
  "cards",
  "cardTags",
  "comments",
  "savedViews",
];

function emptyCounts(): EntityCounts {
  return {
    projects: 0,
    documents: 0,
    hazes: 0,
    tags: 0,
    hazeTags: 0,
    documentTags: 0,
    columns: 0,
    cards: 0,
    cardTags: 0,
    comments: 0,
    savedViews: 0,
    attachments: 0,
  };
}

function iso(d: Date): string {
  return d.toISOString();
}

function isoOrNull(d: Date | null): string | null {
  return d ? d.toISOString() : null;
}

/**
 * Exports all user data across Haze, Ground, Summit, and shared Tags in
 * schemaVersion 1 JSON format without mutating the database.
 */
export async function exportAllData(
  prisma: PrismaClient,
  appVersion: string,
  options?: { includeAttachments?: boolean }
): Promise<PathExportPayload> {
  const includeAttachments = options?.includeAttachments ?? false;
  const [
    projects,
    documents,
    hazes,
    tags,
    hazeTags,
    documentTags,
    columns,
    cards,
    cardTags,
    comments,
    savedViews,
    attachments,
  ] = await Promise.all([
    prisma.project.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.document.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.haze.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.tag.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.hazeTag.findMany(),
    prisma.documentTag.findMany(),
    prisma.column.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.card.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.cardTag.findMany(),
    prisma.comment.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.savedView.findMany({ orderBy: { createdAt: "asc" } }),
    includeAttachments
      ? prisma.attachment.findMany({ orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
  ]);

  return {
    schemaVersion: includeAttachments ? EXPORT_ZIP_SCHEMA_VERSION : EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    data: {
      projects: projects.map((p) => ({
        id: p.id,
        name: p.name,
        createdAt: iso(p.createdAt),
        updatedAt: iso(p.updatedAt),
      })),
      documents: documents.map((d) => ({
        id: d.id,
        title: d.title,
        contentMdx: d.contentMdx,
        parentId: d.parentId,
        projectId: d.projectId,
        sortOrder: d.sortOrder,
        createdAt: iso(d.createdAt),
        updatedAt: iso(d.updatedAt),
      })),
      hazes: hazes.map((h) => ({
        id: h.id,
        contentMdx: h.contentMdx,
        createdAt: iso(h.createdAt),
        updatedAt: iso(h.updatedAt),
      })),
      tags: tags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        createdAt: iso(t.createdAt),
      })),
      hazeTags: hazeTags.map((ht) => ({ hazeId: ht.hazeId, tagId: ht.tagId })),
      documentTags: documentTags.map((dt) => ({ docId: dt.docId, tagId: dt.tagId })),
      columns: columns.map((c) => ({
        id: c.id,
        name: c.name,
        sortOrder: c.sortOrder,
        isDone: c.isDone,
        createdAt: iso(c.createdAt),
        updatedAt: iso(c.updatedAt),
      })),
      cards: cards.map((c) => ({
        id: c.id,
        title: c.title,
        descriptionMdx: c.descriptionMdx,
        priority: c.priority,
        dueDate: isoOrNull(c.dueDate),
        sortOrder: c.sortOrder,
        completedAt: isoOrNull(c.completedAt),
        archivedAt: isoOrNull(c.archivedAt),
        columnId: c.columnId,
        sourceDocumentId: c.sourceDocumentId,
        createdAt: iso(c.createdAt),
        updatedAt: iso(c.updatedAt),
      })),
      cardTags: cardTags.map((ct) => ({ cardId: ct.cardId, tagId: ct.tagId })),
      comments: comments.map((cm) => ({
        id: cm.id,
        body: cm.body,
        cardId: cm.cardId,
        createdAt: iso(cm.createdAt),
        updatedAt: iso(cm.updatedAt),
      })),
      savedViews: savedViews.map((sv) => ({
        id: sv.id,
        name: sv.name,
        criteria: sv.criteria,
        createdAt: iso(sv.createdAt),
        updatedAt: iso(sv.updatedAt),
      })),
      ...(includeAttachments
        ? {
            attachments: attachments.map((att) => ({
              id: att.id,
              filename: att.filename,
              mimeType: att.mimeType,
              size: att.size,
              storageKey: att.storageKey,
              hazeId: att.hazeId,
              documentId: att.documentId,
              cardId: att.cardId,
              createdAt: iso(att.createdAt),
            })),
          }
        : {}),
    },
  };
}

/**
 * Validates that an unknown JSON payload conforms to schemaVersion 1 or 2.
 * Throws ImportValidationError on invalid structure or unsupported version.
 */
export function validateImportPayload(raw: unknown): PathExportPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ImportValidationError("Invalid payload: expected a JSON object");
  }

  const obj = raw as Record<string, unknown>;
  if (
    obj.schemaVersion !== EXPORT_SCHEMA_VERSION &&
    obj.schemaVersion !== EXPORT_ZIP_SCHEMA_VERSION
  ) {
    throw new ImportValidationError(
      `Unsupported or missing schemaVersion: expected ${EXPORT_SCHEMA_VERSION} or ${EXPORT_ZIP_SCHEMA_VERSION}`
    );
  }

  if (!obj.data || typeof obj.data !== "object" || Array.isArray(obj.data)) {
    throw new ImportValidationError("Invalid payload: missing data object");
  }

  const data = obj.data as Record<string, unknown>;
  for (const key of ENTITY_KEYS) {
    if (!Array.isArray(data[key])) {
      throw new ImportValidationError(`Invalid payload: data.${key} must be an array`);
    }
  }
  if (obj.schemaVersion === EXPORT_ZIP_SCHEMA_VERSION && !Array.isArray(data.attachments)) {
    throw new ImportValidationError("Invalid payload: data.attachments must be an array");
  }

  return raw as PathExportPayload;
}

/**
 * Orders documents so parents are always processed before children.
 */
function sortDocumentsTopologically(
  docs: ExportDocument[],
  existingDocIds: Set<string>
): ExportDocument[] {
  const remaining = new Map(docs.map((d) => [d.id, d]));
  const knownIds = new Set(existingDocIds);
  const ordered: ExportDocument[] = [];

  while (remaining.size > 0) {
    let progressed = false;
    for (const [id, doc] of remaining) {
      if (doc.parentId === null || knownIds.has(doc.parentId)) {
        ordered.push(doc);
        knownIds.add(id);
        remaining.delete(id);
        progressed = true;
      }
    }
    if (!progressed) {
      const firstMissing = remaining.values().next().value as ExportDocument;
      throw new ImportValidationError(
        `Document ${firstMissing.id} references missing or cyclic parentId ${firstMissing.parentId}`
      );
    }
  }

  return ordered;
}

function toDate(value: string | undefined): Date {
  return value ? new Date(value) : new Date();
}

/**
 * Imports a validated PathExportPayload into the database in deterministic
 * merge mode inside a single atomic transaction.
 */
export async function importMergeData(
  prisma: PrismaClient,
  payload: PathExportPayload
): Promise<ImportSummary> {
  const { data } = payload;

  return prisma.$transaction(async (tx) => {
    const created = emptyCounts();
    const skipped = emptyCounts();

    // 1. Tags: match by id first, then case-insensitive name.
    const existingTags = await tx.tag.findMany({
      select: { id: true, name: true, color: true },
    });
    const tagById = new Map(existingTags.map((t) => [t.id, t]));
    const tagByLowerName = new Map(existingTags.map((t) => [t.name.toLowerCase(), t]));
    const tagIdMap = new Map<string, string>();

    for (const tag of data.tags) {
      const byId = tagById.get(tag.id);
      const byName = tagByLowerName.get(tag.name.toLowerCase());
      const match = byId ?? byName;

      if (match) {
        tagIdMap.set(tag.id, match.id);
        if (match.color === null && tag.color !== null) {
          await tx.tag.update({ where: { id: match.id }, data: { color: tag.color } });
          match.color = tag.color;
        }
        skipped.tags++;
      } else {
        const createdTag = await tx.tag.create({
          data: {
            id: tag.id,
            name: tag.name,
            color: tag.color,
            createdAt: toDate(tag.createdAt),
          },
          select: { id: true, name: true, color: true },
        });
        tagById.set(createdTag.id, createdTag);
        tagByLowerName.set(createdTag.name.toLowerCase(), createdTag);
        tagIdMap.set(tag.id, createdTag.id);
        created.tags++;
      }
    }

    // 2. Columns: match by id first, then case-insensitive name to avoid duplicating defaults.
    const existingCols = await tx.column.findMany({ select: { id: true, name: true } });
    const colById = new Map(existingCols.map((c) => [c.id, c]));
    const colByLowerName = new Map(existingCols.map((c) => [c.name.toLowerCase(), c]));
    const colIdMap = new Map<string, string>();

    for (const col of data.columns) {
      const match = colById.get(col.id) ?? colByLowerName.get(col.name.toLowerCase());
      if (match) {
        colIdMap.set(col.id, match.id);
        skipped.columns++;
      } else {
        const createdCol = await tx.column.create({
          data: {
            id: col.id,
            name: col.name,
            sortOrder: col.sortOrder,
            isDone: col.isDone,
            createdAt: toDate(col.createdAt),
            updatedAt: toDate(col.updatedAt),
          },
          select: { id: true, name: true },
        });
        colById.set(createdCol.id, createdCol);
        colByLowerName.set(createdCol.name.toLowerCase(), createdCol);
        colIdMap.set(col.id, createdCol.id);
        created.columns++;
      }
    }

    // 3. Projects, Hazes, SavedViews: skip if id exists, otherwise create.
    const existingProjectIds = new Set(
      (await tx.project.findMany({ select: { id: true } })).map((p) => p.id)
    );
    for (const project of data.projects) {
      if (existingProjectIds.has(project.id)) {
        skipped.projects++;
      } else {
        await tx.project.create({
          data: {
            id: project.id,
            name: project.name,
            createdAt: toDate(project.createdAt),
            updatedAt: toDate(project.updatedAt),
          },
        });
        existingProjectIds.add(project.id);
        created.projects++;
      }
    }

    const defaultDesk = await ensureDefaultDesk(tx);
    const existingHazeIds = new Set(
      (await tx.haze.findMany({ select: { id: true } })).map((h) => h.id)
    );
    for (const haze of data.hazes) {
      if (existingHazeIds.has(haze.id)) {
        skipped.hazes++;
      } else {
        await tx.haze.create({
          data: {
            id: haze.id,
            contentMdx: haze.contentMdx,
            deskId: defaultDesk.id,
            createdAt: toDate(haze.createdAt),
            updatedAt: toDate(haze.updatedAt),
          },
        });
        existingHazeIds.add(haze.id);
        created.hazes++;
      }
    }

    const existingViewIds = new Set(
      (await tx.savedView.findMany({ select: { id: true } })).map((v) => v.id)
    );
    for (const view of data.savedViews) {
      if (existingViewIds.has(view.id)) {
        skipped.savedViews++;
      } else {
        await tx.savedView.create({
          data: {
            id: view.id,
            name: view.name,
            criteria: view.criteria as Prisma.InputJsonValue,
            createdAt: toDate(view.createdAt),
            updatedAt: toDate(view.updatedAt),
          },
        });
        existingViewIds.add(view.id);
        created.savedViews++;
      }
    }

    // 4. Documents: topological order so parents precede children.
    const existingDocIds = new Set(
      (await tx.document.findMany({ select: { id: true } })).map((d) => d.id)
    );
    const orderedDocs = sortDocumentsTopologically(data.documents, existingDocIds);
    for (const doc of orderedDocs) {
      if (existingDocIds.has(doc.id)) {
        skipped.documents++;
      } else {
        if (!existingProjectIds.has(doc.projectId)) {
          throw new ImportValidationError(
            `Document ${doc.id} references missing projectId ${doc.projectId}`
          );
        }
        await tx.document.create({
          data: {
            id: doc.id,
            title: doc.title,
            contentMdx: doc.contentMdx,
            parentId: doc.parentId,
            projectId: doc.projectId,
            sortOrder: doc.sortOrder,
            createdAt: toDate(doc.createdAt),
            updatedAt: toDate(doc.updatedAt),
          },
        });
        existingDocIds.add(doc.id);
        created.documents++;
      }
    }

    // 5. Cards: remap columnId, keep sourceDocumentId if present else null.
    const existingCardIds = new Set(
      (await tx.card.findMany({ select: { id: true } })).map((c) => c.id)
    );
    for (const card of data.cards) {
      if (existingCardIds.has(card.id)) {
        skipped.cards++;
      } else {
        const resolvedColumnId = colIdMap.get(card.columnId) ?? card.columnId;
        if (!colById.has(resolvedColumnId)) {
          throw new ImportValidationError(
            `Card ${card.id} references missing columnId ${card.columnId}`
          );
        }
        const resolvedSourceDocId =
          card.sourceDocumentId && existingDocIds.has(card.sourceDocumentId)
            ? card.sourceDocumentId
            : null;
        await tx.card.create({
          data: {
            id: card.id,
            title: card.title,
            descriptionMdx: card.descriptionMdx,
            priority: card.priority,
            dueDate: card.dueDate ? new Date(card.dueDate) : null,
            sortOrder: card.sortOrder,
            completedAt: card.completedAt ? new Date(card.completedAt) : null,
            archivedAt: card.archivedAt ? new Date(card.archivedAt) : null,
            columnId: resolvedColumnId,
            sourceDocumentId: resolvedSourceDocId,
            createdAt: toDate(card.createdAt),
            updatedAt: toDate(card.updatedAt),
          },
        });
        existingCardIds.add(card.id);
        created.cards++;
      }
    }

    // 6. Comments: skip if id exists or cardId missing.
    const existingCommentIds = new Set(
      (await tx.comment.findMany({ select: { id: true } })).map((cm) => cm.id)
    );
    for (const comment of data.comments) {
      if (existingCommentIds.has(comment.id) || !existingCardIds.has(comment.cardId)) {
        skipped.comments++;
      } else {
        await tx.comment.create({
          data: {
            id: comment.id,
            body: comment.body,
            cardId: comment.cardId,
            createdAt: toDate(comment.createdAt),
            updatedAt: toDate(comment.updatedAt),
          },
        });
        existingCommentIds.add(comment.id);
        created.comments++;
      }
    }

    // 7. Pivots: remap tagId and insert with skipDuplicates.
    const validHazeTags = data.hazeTags
      .map((ht) => ({ hazeId: ht.hazeId, tagId: tagIdMap.get(ht.tagId) ?? ht.tagId }))
      .filter((ht) => existingHazeIds.has(ht.hazeId) && tagById.has(ht.tagId));
    if (validHazeTags.length > 0) {
      const res = await tx.hazeTag.createMany({ data: validHazeTags, skipDuplicates: true });
      created.hazeTags = res.count;
      skipped.hazeTags = validHazeTags.length - res.count;
    }

    const validDocTags = data.documentTags
      .map((dt) => ({ docId: dt.docId, tagId: tagIdMap.get(dt.tagId) ?? dt.tagId }))
      .filter((dt) => existingDocIds.has(dt.docId) && tagById.has(dt.tagId));
    if (validDocTags.length > 0) {
      const res = await tx.documentTag.createMany({ data: validDocTags, skipDuplicates: true });
      created.documentTags = res.count;
      skipped.documentTags = validDocTags.length - res.count;
    }

    const validCardTags = data.cardTags
      .map((ct) => ({ cardId: ct.cardId, tagId: tagIdMap.get(ct.tagId) ?? ct.tagId }))
      .filter((ct) => existingCardIds.has(ct.cardId) && tagById.has(ct.tagId));
    if (validCardTags.length > 0) {
      const res = await tx.cardTag.createMany({ data: validCardTags, skipDuplicates: true });
      created.cardTags = res.count;
      skipped.cardTags = validCardTags.length - res.count;
    }

    // 8. Attachments (schemaVersion 2): skip if id or storageKey exists, or target entity missing.
    if (Array.isArray(data.attachments) && data.attachments.length > 0) {
      const existingAtts = await tx.attachment.findMany({
        select: { id: true, storageKey: true },
      });
      const existingAttIds = new Set(existingAtts.map((a) => a.id));
      const existingKeys = new Set(existingAtts.map((a) => a.storageKey));
      for (const att of data.attachments) {
        const hasTarget =
          (att.hazeId && existingHazeIds.has(att.hazeId)) ||
          (att.documentId && existingDocIds.has(att.documentId)) ||
          (att.cardId && existingCardIds.has(att.cardId));
        if (existingAttIds.has(att.id) || existingKeys.has(att.storageKey) || !hasTarget) {
          skipped.attachments++;
        } else {
          await tx.attachment.create({
            data: {
              id: att.id,
              filename: att.filename,
              mimeType: att.mimeType,
              size: att.size,
              storageKey: att.storageKey,
              hazeId: att.hazeId && existingHazeIds.has(att.hazeId) ? att.hazeId : null,
              documentId: att.documentId && existingDocIds.has(att.documentId) ? att.documentId : null,
              cardId: att.cardId && existingCardIds.has(att.cardId) ? att.cardId : null,
              createdAt: toDate(att.createdAt),
            },
          });
          existingAttIds.add(att.id);
          existingKeys.add(att.storageKey);
          created.attachments++;
        }
      }
    }

    return { created, skipped };
  });
}
