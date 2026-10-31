"use client";

import React, { useState, useRef } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  closestCenter,
  pointerWithin,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
  type CollisionDetection,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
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
  /** Callback único: reordenar (mismo padre), mover de padre, o mover a raíz. */
  onReorder: (docId: string, targetParentId: string | null, newSortOrder: number) => void;
  /** Mover a otro proyecto (inserta al final de la raíz del destino). */
  onMoveToProject: (docId: string, projectId: string) => void;
  activeProjectId?: string | null;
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
  onReorder,
  onMoveToProject,
  activeProjectId = null,
  otherProjects = [],
  onProjectExpanded,
}: DocTreeProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropPos, setDropPos] = useState<{ id: string; mode: "sibling" | "child" } | null>(null);
  const [overProject, setOverProject] = useState<string | null>(null);
  // Track the last "over" doc id from dragOver (used in dragEnd to get the deepest target).
  const lastOverIdRef = useRef<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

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
    // DIAG-T3: push (overId, pointer, t) — remove after diagnosis
    (window as any).__overLog?.push({
      id: overId,
      px: e.activatorEvent instanceof PointerEvent
        ? (e.activatorEvent as PointerEvent).clientX
        : -1,
      py: e.activatorEvent instanceof PointerEvent
        ? (e.activatorEvent as PointerEvent).clientY
        : -1,
      t: (window as any).__dragStartAt
        ? performance.now() - (window as any).__dragStartAt
        : 0,
    });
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
    // DIAG-T3: logear el overId que handleDragEnd usa — remove after diagnosis
    (window as any).__apiLog?.push({
      url: "__handleDragEnd",
      params: { id, overId, lastOver: lastOverIdRef.current, eOver: e.over ? String(e.over.id) : null },
      status: 0,
      body: null,
      t: performance.now() - ((window as any).__dragStartAt ?? 0),
    });
    lastOverIdRef.current = null;
    if (overId?.startsWith("proj:") && id) {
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
        renderChildren={(children) => (
          <div>{children.map((c) => renderNode(c, depth + 1))}</div>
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
    // Build a set of all ancestor IDs from the docs tree.
    const ids = new Set(result.map((c) => String(c.id)));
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
    <div className="px-2 py-1">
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
        <div>{nodes.map((n) => renderNode(n, 0))}</div>

        {otherProjects.map((p) => (
          <ProjectDrop
            key={p.id}
            projectId={p.id}
            name={p.name}
            isOver={overProject === p.id}
            onDrop={() => onMoveToProject(draggingId!, p.id)}
          />
        ))}

        <DragOverlay>
          {draggingNode ? (
            <div className="px-2 py-1 text-sm bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-700 rounded shadow-lg">
              {draggingNode.doc.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

/** Project row rendered in the sidebar as a drop target for cross-project moves. */
type ProjectDropProps = {
  projectId: string;
  name: string;
  isOver: boolean;
  onDrop: () => void;
};

function RootDropZone() {
  const { setNodeRef } = useDraggable({ id: "root-dropzone" });
  return <div ref={setNodeRef} className="h-2" aria-label="Soltar en raíz" />;
}

function ProjectDrop({ projectId, name, isOver, onDrop }: ProjectDropProps) {
  const { setNodeRef, isOver: isDroppableOver } = useDroppable({
    id: `proj:${projectId}`,
  });
  return (
    <div
      ref={setNodeRef}
      className={`mt-1 px-3 py-2 text-sm rounded border-2 transition-colors ${
        isOver || isDroppableOver
          ? "border-blue-400 dark:border-blue-500 bg-blue-50 dark:bg-blue-900/20"
          : "border-transparent"
      } cursor-pointer`}
    >
      <span className="text-gray-500 dark:text-gray-400 truncate">{name}</span>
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
  renderChildren,
}: SortableDocNodeProps) {
  const hasChildren = node.children.length > 0;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: node.doc.id });
  const { setNodeRef: setDroppableRef } = useDroppable({ id: node.doc.id });

  return (
    <div style={{ paddingLeft: `${depth * 14 + 6}px` }}>
      {isDropTarget && (
        <div className="flex items-center gap-1 mb-0.5">
          <div className="h-0.5 flex-1 bg-blue-400 dark:bg-blue-500 rounded" />
          <span className="text-[10px] text-blue-500 dark:text-blue-400 shrink-0">
            {dropMode === "child" ? `como hijo de ${node.doc.title}` : `después de ${node.doc.title}`}
          </span>
        </div>
      )}
      <div
        ref={(el) => { setNodeRef(el); setDroppableRef(el); }}
        {...attributes}
        {...listeners}
        data-doc-id={node.doc.id}
        style={{
          opacity: isInvalid ? 0.4 : isDragging ? 0.3 : 1,
          cursor: isInvalid ? "not-allowed" : undefined,
        }}
        className={`group flex items-center gap-1 pr-1 rounded text-sm transition-colors ${
          isSelected
            ? "bg-blue-100 dark:bg-blue-900/40 text-blue-900 dark:text-blue-200"
            : "text-gray-700 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-800/60"
        } ${isDropTarget ? "ring-2 ring-blue-400 dark:ring-blue-500" : ""}`}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggle();
          }}
          className={`w-5 h-5 flex items-center justify-center text-xs shrink-0 ${
            hasChildren
              ? "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
              : "text-gray-300 dark:text-gray-600"
          }`}
          aria-label={hasChildren ? (isOpen ? "Colapsar" : "Expandir") : ""}
        >
          {hasChildren ? (isOpen ? "−" : "+") : "·"}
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
            className="flex-1 min-w-0 px-1 text-sm border border-blue-300 dark:border-blue-700 rounded focus:outline-none bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100"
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
            className="flex-1 min-w-0 truncate text-left"
            title={node.doc.title}
          >
            {node.doc.title}
          </button>
        )}

        <div
          className={`flex items-center gap-0.5 shrink-0 ${
            isSelected || isEditing ? "" : "opacity-0 group-hover:opacity-100"
          }`}
        >
          <RowButton
            title="Crear sub-doc"
            onClick={(e) => {
              e.stopPropagation();
              onCreateChild();
            }}
          >
            +
          </RowButton>
          <RowButton
            title="Eliminar"
            danger
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            ✕
          </RowButton>
        </div>
      </div>
      {hasChildren && isOpen && renderChildren(node.children)}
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
      className={`w-6 h-6 flex items-center justify-center rounded text-xs border transition-colors ${
        danger
          ? "border-gray-300 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-red-100 dark:hover:bg-red-900/30 hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800"
          : "border-gray-300 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-white dark:bg-gray-800 hover:text-gray-800 dark:hover:text-gray-200"
      }`}
    >
      {children}
    </button>
  );
}
