"use client";

import { useLayoutEffect, useRef } from "react";
import {
  useCodeBlockEditorContext,
  type CodeBlockEditorProps,
} from "@mdxeditor/editor";
import { useI18n } from "@/lib/i18n";
import { FOCUS_RING } from "@/components/ui/Button";

export function MinimalCodeBlockEditor({ code, focusEmitter }: CodeBlockEditorProps) {
  const { setCode } = useCodeBlockEditorContext();
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    focusEmitter.subscribe(() => ref.current?.focus());
  }, [focusEmitter]);

  return (
    <textarea
      ref={ref}
      value={code}
      onChange={(e) => setCode(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") e.currentTarget.blur();
      }}
      aria-label={t("ground.slash.code")}
      spellCheck={false}
      rows={Math.max(3, code.split("\n").length)}
      className={`w-full resize-y rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-[0.85em] leading-normal text-ink-primary focus:outline-none ${FOCUS_RING}`}
    />
  );
}
