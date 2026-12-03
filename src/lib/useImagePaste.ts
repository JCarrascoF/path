import { useCallback } from "react";
import type React from "react";
import { api } from "@/lib/api";
import type { AttachmentEntityType } from "@/lib/attachment-types";

function extractImageFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const images: File[] = [];
  if (clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const f = clipboardData.files[i];
      if (f && f.type.startsWith("image/")) images.push(f);
    }
  } else if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) images.push(f);
      }
    }
  }
  return images;
}

/**
 * Handles pasting image files outside an MDXEditor body (e.g. on a title
 * input or anywhere in the card/document panel) by uploading them directly
 * to the entity's attachment tray.
 */
export function useImagePaste({
  entityType,
  entityId,
  ensureEntityId,
  onUploaded,
  onError,
}: {
  entityType: AttachmentEntityType;
  entityId: string | null;
  ensureEntityId?: () => Promise<string | null>;
  onUploaded: () => void;
  onError?: (err: unknown) => void;
}) {
  return useCallback(
    (e: React.ClipboardEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(".mdxeditor") || target?.closest("[contenteditable='true']")) {
        return;
      }
      const images = extractImageFiles(e.clipboardData);
      if (images.length === 0) return;
      e.preventDefault();
      void (async () => {
        try {
          const targetId = entityId ?? (ensureEntityId ? await ensureEntityId() : null);
          if (!targetId) return;
          for (const file of images) {
            await api.uploadAttachment(entityType, targetId, file);
          }
          onUploaded();
        } catch (err) {
          onError?.(err);
        }
      })();
    },
    [entityType, entityId, ensureEntityId, onUploaded, onError]
  );
}
