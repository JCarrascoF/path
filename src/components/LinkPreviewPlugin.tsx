"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { activeEditor$, addComposerChild$, realmPlugin, useCellValue } from "@mdxeditor/editor";
import { $createLinkNode, $isLinkNode } from "@lexical/link";
import {
  $createTextNode,
  $getRoot,
  $getSelection,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  type LexicalEditor,
  type LexicalNode,
} from "lexical";
import { ExternalLink, FileText, Globe, LayoutList } from "lucide-react";
import {
  fetchLinkPreview,
  useLinkPreviewMode,
  type LinkPreviewData,
  type LinkPreviewMode,
} from "@/lib/linkPreview";

type StandaloneLinkItem = {
  key: string;
  url: string;
};

type MeasuredRect = {
  top: number;
  left: number;
  width: number;
};

type PreviewStatus =
  | { state: "loading" }
  | { state: "loaded"; data: LinkPreviewData }
  | { state: "failed" };

const EXTERNAL_URL_RE = /^https?:\/\/[^\s<>"{}|\\^`[\]]+$/i;
const INTERNAL_URL_RE = /^\/(?:ground\?doc=[^\s#]+|summit\/card\/[^\s?#]+)$/i;

function isPreviewableUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (INTERNAL_URL_RE.test(trimmed)) return true;
  if (!EXTERNAL_URL_RE.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isInsideCode(node: LexicalNode | null): boolean {
  let cur: LexicalNode | null = node;
  while (cur) {
    const type = cur.getType();
    if (type === "code" || type === "code-highlight") return true;
    if ($isTextNode(cur) && cur.hasFormat("code")) return true;
    cur = cur.getParent();
  }
  return false;
}

function collectStandaloneLinks(editor: LexicalEditor): StandaloneLinkItem[] {
  const items: StandaloneLinkItem[] = [];
  editor.getEditorState().read(() => {
    const root = $getRoot();
    for (const child of root.getChildren()) {
      if (!$isParagraphNode(child)) continue;
      const meaningful = child
        .getChildren()
        .filter((n) => !($isTextNode(n) && n.getTextContent().trim() === ""));
      if (meaningful.length !== 1) continue;
      const only = meaningful[0];
      if (!$isLinkNode(only)) continue;
      const url = only.getURL().trim();
      if (!isPreviewableUrl(url)) continue;
      items.push({ key: child.getKey(), url });
    }
  });
  return items;
}

function LinkPreviewCard({
  status,
  mode,
  onHeightChange,
  onNavigateInternal,
}: {
  status: PreviewStatus;
  mode: Exclude<LinkPreviewMode, "off">;
  onHeightChange: (height: number) => void;
  onNavigateInternal: (url: string) => void;
}) {
  const cardRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const report = () => onHeightChange(Math.ceil(el.getBoundingClientRect().height));
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeightChange, status, mode]);

  if (status.state === "loading") {
    return (
      <div
        ref={(el) => {
          cardRef.current = el;
        }}
        data-link-preview-loading="true"
        aria-hidden="true"
        className="flex items-center gap-2.5 rounded-md border border-subtle bg-surface-subtle/60 px-3 py-2"
      >
        <div className="h-4 w-4 shrink-0 animate-pulse rounded bg-surface-hover" />
        <div className="h-3.5 w-48 animate-pulse rounded bg-surface-hover" />
      </div>
    );
  }

  if (status.state === "failed") {
    return null;
  }

  const data = status.data;
  const isInternal = data.kind === "internal";

  return (
    <a
      ref={(el) => {
        cardRef.current = el;
      }}
      href={data.url}
      target={isInternal ? undefined : "_blank"}
      rel={isInternal ? undefined : "noopener noreferrer"}
      data-link-preview-card={data.kind}
      data-link-preview-mode={mode}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (isInternal) {
          e.preventDefault();
          onNavigateInternal(data.url);
        }
      }}
      className="group flex items-center justify-between gap-3 rounded-md border border-default bg-surface px-3 py-2 text-left no-underline transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {isInternal ? (
            data.subApp === "ground" ? (
              <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            ) : (
              <LayoutList className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            )
          ) : data.favicon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.favicon}
              alt=""
              width={14}
              height={14}
              className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <Globe className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
          )}

          <span className="truncate text-xs font-medium text-ink-primary">
            {data.title}
          </span>
          <span className="shrink-0 text-[11px] text-ink-muted">
            {isInternal ? data.context : data.domain}
          </span>
          {!isInternal && (
            <ExternalLink
              className="h-3 w-3 shrink-0 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          )}
        </div>

        {mode === "rich" && !isInternal && data.description && (
          <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
            {data.description}
          </p>
        )}
      </div>

      {mode === "rich" && !isInternal && data.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={data.image}
          alt=""
          className="h-12 w-20 shrink-0 rounded object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      )}
    </a>
  );
}

function LinkPreviewOverlay() {
  const editor = useCellValue(activeEditor$);
  const router = useRouter();
  const [mode] = useLinkPreviewMode();
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [items, setItems] = useState<StandaloneLinkItem[]>([]);
  const [statuses, setStatuses] = useState<Record<string, PreviewStatus>>({});
  const [rects, setRects] = useState<Record<string, MeasuredRect>>({});
  const [heights, setHeights] = useState<Record<string, number>>({});
  const styledKeysRef = useRef<Set<string>>(new Set());
  const requestedUrlsRef = useRef<Set<string>>(new Set());

  // Intercept pasting a standalone URL in capture phase so it is stored once as a standard Markdown link.
  useEffect(() => {
    if (!editor) return;
    const attach = (rootEl: HTMLElement | null) => {
      if (!rootEl) return undefined;
      const onPaste = (event: ClipboardEvent) => {
        if (!event.clipboardData) return;
        if (event.clipboardData.files && event.clipboardData.files.length > 0) return;
        const text = event.clipboardData.getData("text/plain")?.trim() ?? "";
        if (!isPreviewableUrl(text)) return;

        let handled = false;
        editor.update(
          () => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection)) return;
            if (isInsideCode(selection.anchor.getNode())) return;

            const selectedText = selection.getTextContent().trim();
            const linkNode = $createLinkNode(text);
            linkNode.append($createTextNode(selectedText || text));
            selection.insertNodes([linkNode]);
            handled = true;
          },
          { discrete: true }
        );

        if (handled) {
          event.preventDefault();
          event.stopPropagation();
        }
      };
      rootEl.addEventListener("paste", onPaste, true);
      return () => rootEl.removeEventListener("paste", onPaste, true);
    };

    let detach = attach(editor.getRootElement());
    const unregRoot = editor.registerRootListener((nextRoot) => {
      detach?.();
      detach = attach(nextRoot);
    });
    return () => {
      detach?.();
      unregRoot();
    };
  }, [editor]);

  // Clear reserved paragraph margins on unmount or when disabled.
  const clearAllMargins = useCallback(() => {
    if (!editor) return;
    for (const key of styledKeysRef.current) {
      const el = editor.getElementByKey(key);
      if (el) el.style.marginBottom = "";
    }
    styledKeysRef.current.clear();
  }, [editor]);

  useEffect(() => {
    return () => clearAllMargins();
  }, [clearAllMargins]);

  // Track standalone link paragraphs in the Lexical tree.
  useEffect(() => {
    if (!editor || mode === "off") {
      clearAllMargins();
      setItems([]);
      return;
    }

    const sync = () => {
      setItems(collectStandaloneLinks(editor));
    };
    sync();
    return editor.registerUpdateListener(() => {
      sync();
    });
  }, [editor, mode, clearAllMargins]);

  // Fetch metadata for newly discovered standalone links when mode !== "off".
  useEffect(() => {
    if (mode === "off") return;
    const uniqueUrls = Array.from(new Set(items.map((i) => i.url)));
    for (const url of uniqueUrls) {
      if (requestedUrlsRef.current.has(url)) continue;
      requestedUrlsRef.current.add(url);
      setStatuses((prev) => (prev[url] ? prev : { ...prev, [url]: { state: "loading" } }));
      void fetchLinkPreview(url).then((data) => {
        setStatuses((cur) => ({
          ...cur,
          [url]: data ? { state: "loaded", data } : { state: "failed" },
        }));
      });
    }
  }, [items, mode]);

  // Measure paragraph positions and reserve vertical space via marginBottom.
  const measureAndReserve = useCallback(() => {
    if (!editor || !overlayRef.current || mode === "off") return;
    const overlayRect = overlayRef.current.getBoundingClientRect();
    const nextRects: Record<string, MeasuredRect> = {};
    const activeKeys = new Set<string>();

    for (const item of items) {
      const status = statuses[item.url];
      const cardHeight = heights[item.key] ?? 0;
      const el = editor.getElementByKey(item.key);
      if (!el || status?.state === "failed") {
        if (el) el.style.marginBottom = "";
        continue;
      }
      activeKeys.add(item.key);
      styledKeysRef.current.add(item.key);

      if (cardHeight > 0) {
        el.style.marginBottom = `${cardHeight + 8}px`;
      }

      const r = el.getBoundingClientRect();
      nextRects[item.key] = {
        top: r.bottom - overlayRect.top + 4,
        left: r.left - overlayRect.left,
        width: r.width,
      };
    }

    for (const key of styledKeysRef.current) {
      if (!activeKeys.has(key)) {
        const el = editor.getElementByKey(key);
        if (el) el.style.marginBottom = "";
        styledKeysRef.current.delete(key);
      }
    }

    setRects(nextRects);
  }, [editor, items, statuses, heights, mode]);

  useLayoutEffect(() => {
    measureAndReserve();
  }, [measureAndReserve]);

  useEffect(() => {
    if (!editor || mode === "off") return;
    const rootEl = editor.getRootElement();
    if (!rootEl) return;
    const ro = new ResizeObserver(() => measureAndReserve());
    ro.observe(rootEl);
    return () => ro.disconnect();
  }, [editor, mode, measureAndReserve]);

  if (mode === "off") return null;

  return (
    <div
      ref={overlayRef}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      {items.map((item) => {
        const rect = rects[item.key];
        const status = statuses[item.url] ?? { state: "loading" as const };
        if (!rect || status.state === "failed") return null;
        return (
          <div
            key={item.key}
            style={{
              top: `${rect.top}px`,
              left: `${rect.left}px`,
              width: `${rect.width}px`,
            }}
            className="pointer-events-auto absolute"
          >
            <LinkPreviewCard
              status={status}
              mode={mode}
              onHeightChange={(h) =>
                setHeights((prev) => (prev[item.key] === h ? prev : { ...prev, [item.key]: h }))
              }
              onNavigateInternal={(target) => router.push(target)}
            />
          </div>
        );
      })}
    </div>
  );
}

export const linkPreviewPlugin = realmPlugin({
  init(realm) {
    realm.pub(addComposerChild$, LinkPreviewOverlay);
  },
});
