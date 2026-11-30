"use client";

import { createContext, useContext } from "react";
import { useLexicalNodeRemove } from "@mdxeditor/editor";
import { FileText, X } from "lucide-react";
import { FOCUS_RING } from "./ui/Button";
import { useI18n } from "@/lib/i18n";

export type SubdocItem = {
  id: string;
  title: string;
};

type SubdocsContextValue = {
  subdocs: SubdocItem[];
  onSelect: (id: string) => void;
};

export const SubdocsContext = createContext<SubdocsContextValue>({
  subdocs: [],
  onSelect: () => {},
});

/** Devuelve `true` si el MDX ya contiene un bloque `<Subdocs />`. */
export function hasSubdocsBlock(contentMdx: string): boolean {
  return /<Subdocs(?:\s*\/?>|\s+[^>]*>)/.test(contentMdx);
}

/** Lista clicable de hijos directos (usada tanto en la sección derivada como en `<Subdocs />`). */
export function SubdocsList({
  subdocs,
  onSelect,
}: {
  subdocs: SubdocItem[];
  onSelect: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <ul className="space-y-0.5">
      {subdocs.map((child) => (
        <li key={child.id}>
          <button
            type="button"
            onClick={() => onSelect(child.id)}
            className={`group flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm text-ink-primary transition-colors hover:bg-surface-hover ${FOCUS_RING}`}
          >
            <FileText className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <span className="truncate underline decoration-border-subtle underline-offset-4 group-hover:decoration-ink-muted">
              {child.title || t("ground.untitled")}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Bloque `<Subdocs />` embebido en MDX (docs/ground/spec/doc-subdocs.md §3).
 * Lee los hijos directos en vivo desde `SubdocsContext`.
 */
export default function SubdocsNode() {
  const { subdocs, onSelect } = useContext(SubdocsContext);
  const removeNode = useLexicalNodeRemove();
  const { t } = useI18n();

  if (subdocs.length === 0) {
    return (
      <div
        contentEditable={false}
        data-subdocs-empty="true"
        className="my-2 inline-flex items-center gap-2 rounded-md border border-dashed border-default px-2.5 py-1 text-xs text-ink-muted"
      >
        <span>{t("ground.noSubdocs")}</span>
        <button
          type="button"
          onClick={removeNode}
          aria-label={t("ground.removeSubdocsBlock")}
          className={`rounded text-ink-muted hover:text-danger ${FOCUS_RING}`}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      contentEditable={false}
      data-testid="mdx-subdocs-block"
      className="my-2"
    >
      <SubdocsList subdocs={subdocs} onSelect={onSelect} />
    </div>
  );
}
