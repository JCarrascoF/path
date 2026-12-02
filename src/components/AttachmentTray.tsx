"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { File as FileIcon, Paperclip, Trash2 } from "lucide-react";
import { api, type AttachmentEntityType, type AttachmentItem } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { AlertBanner } from "@/components/ui/EmptyState";
import { Button, FOCUS_RING } from "@/components/ui/Button";

const RASTER_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type Props = {
  entityType: AttachmentEntityType;
  entityId: string | null;
  ensureEntityId?: () => Promise<string | null>;
  refreshKey?: number;
  compact?: boolean;
  onUploaded?: (att: AttachmentItem) => void;
  onDeleted?: (id: string) => void;
  onCountChange?: (count: number) => void;
};

export default function AttachmentTray({
  entityType,
  entityId,
  ensureEntityId,
  refreshKey = 0,
  compact = false,
  onUploaded,
  onDeleted,
  onCountChange,
}: Props) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const load = useCallback(async () => {
    if (!entityId) {
      setItems([]);
      onCountChangeRef.current?.(0);
      return;
    }
    try {
      const list = await api.listAttachments(entityType, entityId);
      setItems(list);
      onCountChangeRef.current?.(list.length);
    } catch {
      // Ignore transient load errors
    }
  }, [entityType, entityId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const targetId = entityId ?? (ensureEntityId ? await ensureEntityId() : null);
      if (!targetId) return;

      const uploaded: AttachmentItem[] = [];
      for (const file of Array.from(fileList)) {
        const att = await api.uploadAttachment(entityType, targetId, file);
        uploaded.push(att);
        onUploaded?.(att);
      }
      setItems((prev) => {
        const next = [...prev, ...uploaded];
        onCountChangeRef.current?.(next.length);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("attachments.uploadError"));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await api.deleteAttachment(id);
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        onCountChangeRef.current?.(next.length);
        return next;
      });
      onDeleted?.(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("attachments.uploadError"));
    }
  };

  return (
    <section
      aria-label={t("attachments.title")}
      data-testid="attachment-tray"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-lg border transition-colors ${
        dragging ? "border-accent bg-accent-soft/40" : "border-subtle bg-surface-subtle/40"
      } ${compact ? "px-3 py-2" : "px-3 py-2.5"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("attachments.title")}</span>
          {items.length > 0 && <span>({items.length})</span>}
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            data-testid="attachment-file-input"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={uploading}
            data-testid="attachment-upload-button"
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip className="mr-1 h-3 w-3" aria-hidden="true" />
            {uploading ? t("attachments.uploading") : t("attachments.attach")}
          </Button>
        </div>
      </div>

      {error && (
        <AlertBanner className="mt-2" data-testid="attachment-error">
          {error}
        </AlertBanner>
      )}

      {items.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" data-testid="attachment-list">
          {items.map((att) => {
            const isRaster = RASTER_IMAGE_MIMES.has(att.mimeType.split(";")[0]?.trim().toLowerCase() ?? "");
            return (
              <li
                key={att.id}
                data-attachment-id={att.id}
                className="group flex max-w-full items-center gap-2 rounded-md border border-subtle bg-surface px-2 py-1 text-xs shadow-xs"
              >
                {isRaster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={att.url}
                    alt={att.filename}
                    className="h-6 w-6 shrink-0 rounded object-cover"
                  />
                ) : (
                  <FileIcon className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                )}
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t("attachments.download")}
                  className={`max-w-[180px] truncate font-medium text-ink-primary hover:underline ${FOCUS_RING}`}
                >
                  {att.filename}
                </a>
                <span className="shrink-0 text-[11px] text-ink-muted">
                  {formatBytes(att.size)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(att.id)}
                  aria-label={`${t("attachments.delete")}: ${att.filename}`}
                  title={t("attachments.delete")}
                  className={`shrink-0 rounded p-0.5 text-ink-muted hover:text-danger ${FOCUS_RING}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
