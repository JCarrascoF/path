"use client";

import React, { useState, useRef } from "react";
import { ChevronRight, Copy, Dot, Eye, EyeOff, FileText, Link2, MoreVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { FOCUS_RING } from "./ui/Button";
import { ContextMenu, type ContextMenuItem } from "./ui/ContextMenu";
import { useI18n } from "@/lib/i18n";
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  closestCenter,
  pointerWithin,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
  type CollisionDetection,
} from "@dnd-kit/core";
import {
  DND_DROP_RING_CLASS,
  DND_DROP_TARGET_CLASS,
  DND_OVERLAY_CLASS,
  DND_SOURCE_CLASS,
  DND_TRANSITION_CLASS,
  getDndDropAnimation,
  useDndSensors,
} from "@/lib/dnd";
import type { DocTreeNode, Document } from "@/lib/api";

/**
 * Resultado de un drop resuelto en el árbol (o en la fila de un proyecto).
 * - `targetParentId: null` → raíz.
 * - `newSortOrder` → índice insertado en la lista de hermanos destino SIN el doc arrastrado (0..len).
 * - `projectId` → si el drop es en OTRO proyecto (PATCH /api/docs/:id { projectId }).
 */
export type DndDropTarget = {
  docId: string;
  targetParentId: string | null;
  newSortOrder: number;
  projectId?: string;
};

type DocTreeProps = {
  nodes: DocTreeNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreateChild: (parentId: string) => void;
  onDelete: (docId: string, descendants: number) => void;
  onRename: (docId: string, title: string) => void;
  onDuplicate?: (docId: string) => void;
  onCopyLink?: (docId: string) => void;
  onToggleSubdocs?: (docId: string) => void;
  onInsertSubdocs?: (docId: string) => void;
  /** Callback único: reordenar (mismo padre), mover de padre, o mover a raíz. */
  onReorder: (docId: string, targetParentId: string | null, newSortOrder: number) => void;
  /** Mover a otro proyecto (inserta al final de la raíz del destino). */
  onMoveToProject: (docId: string, projectId: string) => void;
  /** Filas de proyecto NO activo, mostradas como drop targets en el sidebar. */
  otherProjects?: { id: string; name: string }[];
  onProjectExpanded?: (projectId: string | null) => void;
};

export default function DocTree({
  nodes,
  selectedId,
  onSelect,
  onCreateChild,
  onDelete,
  onRename,
  onDuplicate,
  onCopyLink,
  onToggleSubdocs,
  onInsertSubdocs,
  onReorder,
  onMoveToProject,
  otherProjects = [],
  onProjectExpanded,
}: DocTreeProps) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    docId: string;
    descendants: number;
    x: number;
    y: number;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropPos, setDropPos] = useState<{ id: string; mode: "sibling" | "child" } | null>(null);
  const [overProject, setOverProject] = useState<string | null>(null);
  // Track the last "over" doc id from dragOver (used in dragEnd to get the deepest target).
  const lastOverIdRef = useRef<string | null>(null);

  const sensors = useDndSensors();

  const flat = nodes.flatMap(collectIds);
  const byId = new Map(flat.map((n) => [n.doc.id, n]));
  const docById = (id: string) => byId.get(id)?.doc;
  // Invalid targets: el doc arrastrado + sus descendientes (R4).
  const invalidIds = new Set<string>();
  if (draggingId) {
    const add = (id: string) => {
      invalidIds.add(id);
      for (const c of flat) if (c.doc.parentId === id) add(c.doc.id);
    };
    add(draggingId);
  }

  const handleDragStart = (e: DragStartEvent) => {
    setDraggingId(String(e.active.id));
  };

  const handleDragOver = (e: DragOverEvent) => {
    const overId = e.over ? String(e.over.id) : null;
    setOverProject(overId?.startsWith("proj:") ? overId.slice(5) : null);

    if (overId?.startsWith("proj:")) {
      setDropPos(null);
      lastOverIdRef.current = overId;
      onProjectExpanded?.(overId.slice(5));
      return;
    }
    if (!overId) {
      setDropPos(null);
      lastOverIdRef.current = null;
      return;
    }
    onProjectExpanded?.(null);
    // Drop indicator: reordenar (sibling) si mismo padre, "como hijo" si otro (R5).
    if (!draggingId || invalidIds.has(overId)) {
      setDropPos(null);
      lastOverIdRef.current = overId;
      return;
    }
    const dragged = docById(draggingId);
    const over = docById(overId);
    if (!over) { lastOverIdRef.current = overId; return; }

    setDropPos({ id: overId, mode: dragged && dragged.parentId === over.parentId ? "sibling" : "child" });
    lastOverIdRef.current = overId;
    // Expand the ancestors of the over-item so the target is visible.
    const doc = docById(overId);
    if (doc) {
      setExpanded((prev) => {
        const next = { ...prev };
        let p = doc.parentId;
        while (p) {
          next[p] = true;
          p = docById(p)?.parentId ?? null;
        }
        return next;
      });
    }
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const id = e.active.id ? String(e.active.id) : null;
    // Use the last overId from dragOver (deepest target) instead of e.over.id
    // (which may be the parent, not the child, due to collision detection).
    const overId = lastOverIdRef.current ?? (e.over ? String(e.over.id) : null);
    lastOverIdRef.current = null;
    if (overId?.startsWith("proj:") && id) {
      setDraggingId(null);
      setDropPos(null);
      setOverProject(null);
      onMoveToProject(id, overId.slice(5));
      return;
    }
    setDraggingId(null);
    setDropPos(null);
    setOverProject(null);
    if (!id) return;
    if (!overId) {
      const doc = docById(id);
      if (!doc || doc.parentId === null) return;
      const rootCount = nodes.filter((n) => n.doc.id !== id).length;
      onReorder(id, null, rootCount);
      return;
    }

    const doc = docById(id);
    const overDoc = docById(overId);
    if (!doc) return;

    // Invalid target: propio doc o descendencia (R4).
    if (overDoc && invalidIds.has(overId)) return;

    // Drop en la zona raíz explícita del proyecto activo.
    if (overId === "root-dropzone") {
      if (doc.parentId === null) return;
      const rootCount = nodes.filter((n) => n.doc.id !== id).length;
      onReorder(id, null, rootCount);
      return;
    }
    if (!overDoc) return;

    // If over is a sibling (same parent) → reorder after over (R1).
    // If over is NOT a sibling → re-parent under over (R3).
    const docIndex = siblingsIndex(doc);
    const overIndex = siblingsIndex(overDoc);
    const sameParent = doc.parentId === overDoc.parentId;

    if (sameParent) {
      const targetIndex = overIndex > docIndex ? overIndex : overIndex + 1;
      if (targetIndex === docIndex) return; // no-op (T2)
      onReorder(id, doc.parentId, targetIndex);
    } else {
      const overNode = byId.get(overDoc.id);
      const childCount = overNode ? overNode.children.length : 0;
      onReorder(id, overDoc.id, childCount);
      setExpanded((prev) => ({ ...prev, [overDoc.id]: true }));
    }
  };

  const toggle = (id: string) => setExpanded((e) => ({ ...e, [id]: !e[id] }));

  const siblingsIndex = (doc: Document): number => {
    if (doc.parentId === null) return nodes.findIndex((n) => n.doc.id === doc.id);
    const parent = nodes.find((n) => n.doc.id === doc.parentId);
    return parent?.children.findIndex((c) => c.doc.id === doc.id) ?? -1;
  };

  const renderNode = (node: DocTreeNode, depth: number) => {
    return React.cloneElement(
      <SortableDocNode
        node={node}
        depth={depth}
        isSelected={node.doc.id === selectedId}
        isEditing={editingId === node.doc.id}
        isOpen={expanded[node.doc.id] ?? false}
        isInvalid={invalidIds.has(node.doc.id)}
        isDropTarget={dropPos?.id === node.doc.id}
        dropMode={dropPos?.id === node.doc.id ? dropPos.mode : null}
        onToggle={() => toggle(node.doc.id)}
        onSelect={() => onSelect(node.doc.id)}
        onStartEdit={() => setEditingId(node.doc.id)}
        onEndEdit={(value) => {
          setEditingId(null);
          if (value && value !== node.doc.title) onRename(node.doc.id, value);
        }}
        onCreateChild={() => {
          setExpanded((prev) => ({ ...prev, [node.doc.id]: true }));
          onCreateChild(node.doc.id);
        }}
        onDelete={() => onDelete(node.doc.id, node.children.length)}
        onContextMenu={(x, y) =>
          setContextMenu({ docId: node.doc.id, descendants: node.children.length, x, y })
        }
        renderChildren={(children) => (
          <div className="mt-0.5 space-y-0.5">{children.map((c) => renderNode(c, depth + 1))}</div>
        )}
      />,
      { key: node.doc.id }
    );
  };

  const draggingNode = draggingId ? flat.find((n) => n.doc.id === draggingId) : null;

  // Collision detection: use pointerWithin to find all droppables containing the
  // pointer. When multiple match (e.g. parent + child), prefer the DEEPEST one
  // (the child) because that's the most specific drop target. For proj: drops,
  // prefer them over doc drops (cross-project takes priority).
  const collision: CollisionDetection = (args) => {
    const result = pointerWithin(args);
    if (result.length === 0) return closestCenter(args);
    if (result.length === 1) return result;
    // Separate proj: drops from doc drops.
    const projDrops = result.filter((c) => String(c.id).startsWith("proj:"));
    if (projDrops.length > 0) return projDrops;
    // For doc drops: prefer the deepest (child) over ancestors.
    // A doc is "deepest" if none of the other result items are its children.
    // Simple heuristic: the item with the MOST ancestors in the result is deepest.
    const depthOf = (docId: string) => {
      let depth = 0;
      let p = docById(docId)?.parentId;
      while (p) {
        depth++;
        p = docById(p)?.parentId;
      }
      return depth;
    };
    const sorted = [...result].sort(
      (a, b) => depthOf(String(b.id)) - depthOf(String(a.id))
    );
    return sorted;
  };

  return (
    <div className="py-0.5">
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={() => {
          setDraggingId(null);
          setDropPos(null);
          setOverProject(null);
        }}
      >
        <RootDropZone />
        <div className="space-y-0.5">{nodes.map((n) => renderNode(n, 0))}</div>

        {draggingId !== null &&
          otherProjects.map((p) => (
            <ProjectDrop
              key={p.id}
              projectId={p.id}
              name={p.name}
              isOver={overProject === p.id}
            />
          ))}

        <DragOverlay dropAnimation={getDndDropAnimation()}>
          {draggingNode ? (
            <div className={`rounded-md px-2 py-1 text-sm text-ink-primary ${DND_OVERLAY_CLASS}`}>
              {draggingNode.doc.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          items={[
            {
              label: t("ground.rename"),
              icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
              onSelect: () => setEditingId(contextMenu.docId),
            },
            ...(onDuplicate
              ? [
                  {
                    label: t("ground.duplicate"),
                    icon: <Copy className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: () => onDuplicate(contextMenu.docId),
                  } satisfies ContextMenuItem,
                ]
              : []),
            ...(onCopyLink
              ? [
                  {
                    label: t("ground.copyLink"),
                    icon: <Link2 className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: () => onCopyLink(contextMenu.docId),
                  } satisfies ContextMenuItem,
                ]
              : []),
            ...(onToggleSubdocs
              ? [
                  (() => {
                    const visible = docById(contextMenu.docId)?.showSubdocs !== false;
                    return {
                      label: visible ? t("ground.hideSubdocs") : t("ground.showSubdocs"),
                      icon: visible ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      ),
                      onSelect: () => onToggleSubdocs(contextMenu.docId),
                    } satisfies ContextMenuItem;
                  })(),
                ]
              : []),
            ...(onInsertSubdocs && contextMenu.docId === selectedId
              ? [
                  {
                    label: t("ground.insertSubdocs"),
                    icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: () => onInsertSubdocs(contextMenu.docId),
                  } satisfies ContextMenuItem,
                ]
              : []),
            {
              label: t("ground.delete"),
              icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
              danger: true,
              onSelect: () => onDelete(contextMenu.docId, contextMenu.descendants),
            },
          ]}
        />
      )}
    </div>
  );
}

/** Project row rendered in the sidebar as a drop target for cross-project moves. */
type ProjectDropProps = {
  projectId: string;
  name: string;
  isOver: boolean;
};

function RootDropZone() {
  const { setNodeRef } = useDraggable({ id: "root-dropzone" });
  const { t } = useI18n();
  return <div ref={setNodeRef} className="h-1" aria-label={t("ground.dropRoot")} />;
}

function ProjectDrop({ projectId, name, isOver }: ProjectDropProps) {
  const { setNodeRef, isOver: isDroppableOver } = useDroppable({
    id: `proj:${projectId}`,
  });
  return (
    <div
      ref={setNodeRef}
      className={`mt-1 cursor-pointer rounded-md border-2 px-3 py-2 text-sm ${DND_TRANSITION_CLASS} ${
        isOver || isDroppableOver
          ? DND_DROP_TARGET_CLASS
          : "border-transparent"
      }`}
    >
      <span className="truncate text-ink-muted">{name}</span>
    </div>
  );
}

/** Flatten the tree into a list of all nodes (pre-order). */
function collectIds(node: DocTreeNode): DocTreeNode[] {
  return [node, ...node.children.flatMap(collectIds)];
}

type SortableDocNodeProps = {
  node: DocTreeNode;
  depth: number;
  isSelected: boolean;
  isEditing: boolean;
  isOpen: boolean;
  isInvalid: boolean;
  isDropTarget: boolean;
  dropMode: "sibling" | "child" | null;
  onToggle: () => void;
  onSelect: () => void;
  onStartEdit: () => void;
  onEndEdit: (value: string) => void;
  onCreateChild: () => void;
  onDelete: () => void;
  onContextMenu: (x: number, y: number) => void;
  renderChildren: (children: DocTreeNode[]) => React.ReactNode;
};

function SortableDocNode({
  node,
  depth,
  isSelected,
  isEditing,
  isOpen,
  isInvalid,
  isDropTarget,
  dropMode,  onToggle,
  onSelect,
  onStartEdit,
  onEndEdit,
  onCreateChild,
  onDelete,
  onContextMenu,
  renderChildren,
}: SortableDocNodeProps) {
  const hasChildren = node.children.length > 0;
  const { t } = useI18n();

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: node.doc.id });
  const { setNodeRef: setDroppableRef } = useDroppable({ id: node.doc.id });

  return (
    <div style={{ paddingLeft: `${depth * 14 + 6}px` }}>
      {isDropTarget && (
        <div className="mb-0.5 flex items-center gap-1">
          <div className="h-0.5 flex-1 rounded bg-interactive" />
          <span className="shrink-0 text-[11px] text-link">
            {dropMode === "child" ? `como hijo de ${node.doc.title}` : `después de ${node.doc.title}`}
          </span>
        </div>
      )}
      <div
        ref={(el) => { setNodeRef(el); setDroppableRef(el); }}
        {...attributes}
        {...listeners}
        data-doc-id={node.doc.id}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e.clientX, e.clientY);
        }}
        style={{
          cursor: isInvalid ? "not-allowed" : undefined,
        }}
        className={`group flex items-center gap-1 rounded-md py-1 pr-1.5 text-sm ${DND_TRANSITION_CLASS} ${
          isInvalid || isDragging ? DND_SOURCE_CLASS : ""
        } ${
          isSelected
            ? "bg-surface-hover font-medium text-ink-primary"
            : "text-ink-secondary hover:bg-surface-hover/60"
        } ${isDropTarget ? DND_DROP_RING_CLASS : ""}`}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggle();
          }}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${FOCUS_RING} ${
            hasChildren
              ? "text-ink-muted hover:text-ink-primary"
              : "text-ink-muted opacity-40"
          }`}
          aria-label={hasChildren ? (isOpen ? t("ground.collapse") : t("ground.expand")) : ""}
        >
          {hasChildren ? (
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] ${
                isOpen ? "rotate-90" : ""
              }`}
              aria-hidden="true"
            />
          ) : (
            <Dot className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        {isEditing ? (
          <input
            autoFocus
            defaultValue={node.doc.title}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              const value = e.target.value.trim();
              onEndEdit(value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") onEndEdit(node.doc.title);
            }}
            className={`min-w-0 flex-1 rounded border border-default bg-surface px-1 text-sm text-ink-primary ${FOCUS_RING}`}
          />
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onStartEdit();
            }}
            className={`min-w-0 flex-1 truncate rounded text-left ${FOCUS_RING}`}
            title={node.doc.title}
          >
            {node.doc.title}
          </button>
        )}

        <div
          className={`flex shrink-0 items-center gap-0.5 ${
            isSelected || isEditing
              ? ""
              : "opacity-0 group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100"
          }`}
        >
          <span className="md:hidden">
            <RowButton
              title={t("ground.actions")}
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                onContextMenu(rect.left, rect.bottom);
              }}
            >
              <MoreVertical className="h-3 w-3" aria-hidden="true" />
            </RowButton>
          </span>
          <RowButton
            title={t("ground.newSubdoc")}
            onClick={(e) => {
              e.stopPropagation();
              onCreateChild();
            }}
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </RowButton>
          <RowButton
            title={t("ground.delete")}
            danger
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </RowButton>
        </div>
      </div>
      {hasChildren && (
        <div
          aria-hidden={!isOpen}
          className={`grid transition-[grid-template-rows,opacity,visibility] duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] motion-reduce:transition-none ${
            isOpen
              ? "grid-rows-[1fr] opacity-100 visible"
              : "pointer-events-none invisible grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 overflow-hidden">{renderChildren(node.children)}</div>
        </div>
      )}
    </div>
  );
}

function RowButton({
  title,
  onClick,
  danger,
  children,
}: {
  title: string;
  onClick: (e: React.MouseEvent) => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`flex h-5 w-5 items-center justify-center rounded text-xs text-ink-muted transition-colors ${FOCUS_RING} ${
        danger
          ? "hover:bg-red-100 hover:text-danger dark:hover:bg-red-900/30"
          : "hover:bg-surface hover:text-ink-primary"
      }`}
    >
      {children}
    </button>
  );
}
