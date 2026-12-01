"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Cell,
  activeEditor$,
  addComposerChild$,
  insertCodeBlock$,
  insertMarkdown$,
  insertTable$,
  insertThematicBreak$,
  realmPlugin,
  useCellValue,
  usePublisher,
} from "@mdxeditor/editor";
import { $createHeadingNode, $createQuoteNode } from "@lexical/rich-text";
import { $setBlocksType } from "@lexical/selection";
import {
  INSERT_CHECK_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
} from "@lexical/list";
import {
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_HIGH,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  KEY_TAB_COMMAND,
  type LexicalNode,
  type TextNode,
} from "lexical";
import {
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  PlusSquare,
  Quote,
  Subtitles,
  Table,
} from "lucide-react";
import { useI18n, type MessageKey } from "@/lib/i18n";
import {
  filterEmojis,
  findEmojiExact,
  type EmojiEntry,
} from "@/lib/emojiCatalog";

export type QuickCommandsOptions = {
  withTaskComponent: boolean;
  withSubdocsComponent: boolean;
  onInsertTask?: (selectedText: string) => void;
};

const quickCommandsOptions$ = Cell<QuickCommandsOptions>({
  withTaskComponent: true,
  withSubdocsComponent: true,
});

const EMOJI_EXACT_RE = /(?:^|\s):([a-zA-Z0-9_+-]{2,32}):$/;
const EMOJI_QUERY_RE = /(?:^|\s):([a-zA-Z0-9_+-]{2,32})$/;
const SLASH_QUERY_RE = /(?:^|\s)\/([a-zA-Z0-9_-]*)$/;

type SlashCommandDef = {
  id: string;
  labelKey: MessageKey;
  /** Aliases in English and Spanish so bilingual filtering always works (R14). */
  aliases: string[];
  icon: typeof Heading1;
  requiresTask?: boolean;
  requiresSubdocs?: boolean;
};

const SLASH_COMMANDS: SlashCommandDef[] = [
  { id: "h1", labelKey: "ground.slash.h1", aliases: ["h1", "heading1", "titulo1"], icon: Heading1 },
  { id: "h2", labelKey: "ground.slash.h2", aliases: ["h2", "heading2", "titulo2"], icon: Heading2 },
  { id: "h3", labelKey: "ground.slash.h3", aliases: ["h3", "heading3", "titulo3"], icon: Heading3 },
  { id: "list", labelKey: "ground.slash.list", aliases: ["list", "bullet", "ul", "lista"], icon: List },
  { id: "num", labelKey: "ground.slash.num", aliases: ["num", "numbered", "ol", "numerada"], icon: ListOrdered },
  { id: "todo", labelKey: "ground.slash.todo", aliases: ["todo", "checklist", "check", "tarea", "tareas"], icon: ListTodo },
  { id: "quote", labelKey: "ground.slash.quote", aliases: ["quote", "blockquote", "cita"], icon: Quote },
  { id: "code", labelKey: "ground.slash.code", aliases: ["code", "codeblock", "codigo"], icon: Code },
  { id: "table", labelKey: "ground.slash.table", aliases: ["table", "tabla"], icon: Table },
  { id: "divider", labelKey: "ground.slash.divider", aliases: ["divider", "hr", "separator", "separador"], icon: Minus },
  { id: "task", labelKey: "ground.slash.task", aliases: ["task", "card"], icon: PlusSquare, requiresTask: true },
  { id: "subdocs", labelKey: "ground.slash.subdocs", aliases: ["subdocs", "subdocuments", "subdocumentos"], icon: Subtitles, requiresSubdocs: true },
];

type MenuState =
  | {
      kind: "emoji";
      query: string;
      replaceLength: number;
      top: number;
      left: number;
      items: EmojiEntry[];
    }
  | {
      kind: "slash";
      query: string;
      replaceLength: number;
      top: number;
      left: number;
      items: Array<SlashCommandDef & { label: string }>;
    };

function isInsideCode(node: TextNode): boolean {
  if (node.hasFormat("code")) return true;
  let cur: LexicalNode | null = node;
  while (cur) {
    const type = cur.getType();
    if (type === "code" || type === "codeblock" || type === "code-highlight") {
      return true;
    }
    cur = cur.getParent();
  }
  return false;
}

function getCaretPosition(): { top: number; left: number } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  let rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    const clientRect = range.getClientRects()[0];
    if (clientRect) {
      rect = clientRect;
    } else if (range.startContainer.parentElement) {
      rect = range.startContainer.parentElement.getBoundingClientRect();
    }
  }
  if (!rect || (rect.top === 0 && rect.left === 0 && rect.height === 0)) {
    return null;
  }
  const menuWidth = 240;
  const estimatedHeight = 260;
  const flipUp = rect.bottom + estimatedHeight > window.innerHeight;
  const top = flipUp ? Math.max(8, rect.top - estimatedHeight) : rect.bottom + 6;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
  return { top, left };
}

function QuickCommandsPopover() {
  const { t } = useI18n();
  const activeEditor = useCellValue(activeEditor$);
  const options = useCellValue(quickCommandsOptions$);
  const insertCodeBlock = usePublisher(insertCodeBlock$);
  const insertTable = usePublisher(insertTable$);
  const insertThematicBreak = usePublisher(insertThematicBreak$);
  const insertMarkdown = usePublisher(insertMarkdown$);

  const [menu, setMenu] = useState<MenuState | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const availableSlashCommands = useMemo(() => {
    return SLASH_COMMANDS.filter((cmd) => {
      if (cmd.requiresTask && (!options.withTaskComponent || !options.onInsertTask)) {
        return false;
      }
      if (cmd.requiresSubdocs && !options.withSubdocsComponent) {
        return false;
      }
      return true;
    }).map((cmd) => ({ ...cmd, label: t(cmd.labelKey) }));
  }, [options.withTaskComponent, options.withSubdocsComponent, options.onInsertTask, t]);

  const filterSlash = useCallback(
    (query: string) => {
      const q = query.trim().toLowerCase();
      if (!q) return availableSlashCommands;
      return availableSlashCommands.filter(
        (cmd) =>
          cmd.id.includes(q) ||
          cmd.label.toLowerCase().includes(q) ||
          cmd.aliases.some((a) => a.includes(q))
      );
    },
    [availableSlashCommands]
  );

  const replaceTriggerText = useCallback(
    (replaceLength: number, replacement: string): boolean => {
      if (!activeEditor) return false;
      let replaced = false;
      activeEditor.update(
        () => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;
          const anchor = selection.anchor.getNode();
          if (!$isTextNode(anchor)) return;
          const offset = selection.anchor.offset;
          if (offset < replaceLength) return;
          anchor.spliceText(offset - replaceLength, replaceLength, replacement, true);
          replaced = true;
        },
        { discrete: true }
      );
      return replaced;
    },
    [activeEditor]
  );

  const executeSlashAction = useCallback(
    (id: string) => {
      if (!activeEditor) return;
      switch (id) {
        case "h1":
        case "h2":
        case "h3":
          activeEditor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createHeadingNode(id));
            }
          });
          break;
        case "quote":
          activeEditor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              $setBlocksType(selection, () => $createQuoteNode());
            }
          });
          break;
        case "list":
          activeEditor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined);
          break;
        case "num":
          activeEditor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined);
          break;
        case "todo":
          activeEditor.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined);
          break;
        case "code":
          insertCodeBlock({});
          break;
        case "table":
          insertTable({ rows: 2, columns: 2 });
          break;
        case "divider":
          insertThematicBreak();
          break;
        case "task":
          options.onInsertTask?.("");
          break;
        case "subdocs":
          insertMarkdown("<Subdocs />\n");
          break;
      }
    },
    [
      activeEditor,
      insertCodeBlock,
      insertMarkdown,
      insertTable,
      insertThematicBreak,
      options,
    ]
  );

  const confirmSelection = useCallback(
    (index: number) => {
      if (!menu) return;
      if (menu.kind === "emoji") {
        const entry = menu.items[index];
        if (!entry) return;
        replaceTriggerText(menu.replaceLength, entry.emoji);
        setMenu(null);
      } else {
        const cmd = menu.items[index];
        if (!cmd) return;
        replaceTriggerText(menu.replaceLength, "");
        setMenu(null);
        queueMicrotask(() => executeSlashAction(cmd.id));
      }
    },
    [executeSlashAction, menu, replaceTriggerText]
  );

  const stateRef = useRef<{
    menu: MenuState | null;
    selectedIndex: number;
    confirmSelection: (index: number) => void;
  }>({ menu, selectedIndex, confirmSelection });
  stateRef.current = { menu, selectedIndex, confirmSelection };

  useEffect(() => {
    if (!activeEditor) return;

    const unregisterUpdate = activeEditor.registerUpdateListener(({ editorState }) => {
      let nextMenu = null as MenuState | null;
      let autoReplace: { length: number; emoji: string } | null = null;

      editorState.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;
        const anchor = selection.anchor.getNode();
        if (!$isTextNode(anchor) || isInsideCode(anchor)) return;

        const textBefore = anchor.getTextContent().slice(0, selection.anchor.offset);

        const exactMatch = EMOJI_EXACT_RE.exec(textBefore);
        if (exactMatch) {
          const entry = findEmojiExact(exactMatch[1]);
          if (entry) {
            autoReplace = { length: exactMatch[1].length + 2, emoji: entry.emoji };
            return;
          }
        }

        const emojiMatch = EMOJI_QUERY_RE.exec(textBefore);
        if (emojiMatch) {
          const items = filterEmojis(emojiMatch[1], 8);
          if (items.length > 0) {
            const pos = getCaretPosition();
            if (pos) {
              nextMenu = {
                kind: "emoji",
                query: emojiMatch[1],
                replaceLength: emojiMatch[1].length + 1,
                top: pos.top,
                left: pos.left,
                items,
              };
            }
          }
          return;
        }

        const slashMatch = SLASH_QUERY_RE.exec(textBefore);
        if (slashMatch) {
          const items = filterSlash(slashMatch[1]);
          if (items.length > 0) {
            const pos = getCaretPosition();
            if (pos) {
              nextMenu = {
                kind: "slash",
                query: slashMatch[1],
                replaceLength: slashMatch[1].length + 1,
                top: pos.top,
                left: pos.left,
                items,
              };
            }
          }
        }
      });

      if (autoReplace) {
        const { length, emoji } = autoReplace;
        setMenu(null);
        queueMicrotask(() => replaceTriggerText(length, emoji));
        return;
      }

      const prev = stateRef.current.menu;
      setMenu(nextMenu);
      if (!prev || prev.kind !== nextMenu?.kind || prev.query !== nextMenu?.query) {
        setSelectedIndex(0);
      }
    });

    const unregisterDown = activeEditor.registerCommand(
      KEY_ARROW_DOWN_COMMAND,
      (event) => {
        const { menu: m } = stateRef.current;
        if (!m || m.items.length === 0) return false;
        event?.preventDefault();
        setSelectedIndex((i) => (i + 1) % m.items.length);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    const unregisterUp = activeEditor.registerCommand(
      KEY_ARROW_UP_COMMAND,
      (event) => {
        const { menu: m } = stateRef.current;
        if (!m || m.items.length === 0) return false;
        event?.preventDefault();
        setSelectedIndex((i) => (i - 1 + m.items.length) % m.items.length);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    const unregisterEnter = activeEditor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        const { menu: m, selectedIndex: idx, confirmSelection: confirm } = stateRef.current;
        if (!m || m.items.length === 0) return false;
        event?.preventDefault();
        confirm(idx);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    const unregisterTab = activeEditor.registerCommand(
      KEY_TAB_COMMAND,
      (event) => {
        const { menu: m, selectedIndex: idx, confirmSelection: confirm } = stateRef.current;
        if (!m || m.items.length === 0) return false;
        event?.preventDefault();
        confirm(idx);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    const unregisterEscape = activeEditor.registerCommand(
      KEY_ESCAPE_COMMAND,
      (event) => {
        const { menu: m } = stateRef.current;
        if (!m) return false;
        event?.preventDefault();
        setMenu(null);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    return () => {
      unregisterUpdate();
      unregisterDown();
      unregisterUp();
      unregisterEnter();
      unregisterTab();
      unregisterEscape();
    };
  }, [activeEditor, filterSlash, replaceTriggerText]);

  if (!menu) return null;

  return (
    <div
      role="listbox"
      aria-label={menu.kind === "emoji" ? t("ground.emoji.listLabel") : t("ground.slash.listLabel")}
      style={{ top: menu.top, left: menu.left }}
      onMouseDown={(e) => e.preventDefault()}
      className="fixed z-40 w-60 max-h-64 overflow-y-auto rounded-lg border border-default bg-surface p-1 shadow-lg"
    >
      {menu.kind === "emoji"
        ? menu.items.map((entry, idx) => (
            <button
              key={entry.shortcode}
              type="button"
              role="option"
              aria-selected={idx === selectedIndex}
              onClick={() => confirmSelection(idx)}
              className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${
                idx === selectedIndex
                  ? "bg-surface-hover text-ink-primary"
                  : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
              }`}
            >
              <span className="text-base leading-none">{entry.emoji}</span>
              <span className="truncate font-mono">:{entry.shortcode}:</span>
            </button>
          ))
        : menu.items.map((cmd, idx) => {
            const Icon = cmd.icon;
            return (
              <button
                key={cmd.id}
                type="button"
                role="option"
                aria-selected={idx === selectedIndex}
                onClick={() => confirmSelection(idx)}
                className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs ${
                  idx === selectedIndex
                    ? "bg-surface-hover text-ink-primary"
                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{cmd.label}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                  /{cmd.id}
                </span>
              </button>
            );
          })}
    </div>
  );
}

export const quickCommandsPlugin = realmPlugin<QuickCommandsOptions>({
  init(realm, params) {
    if (params) {
      realm.pub(quickCommandsOptions$, params);
    }
    realm.pub(addComposerChild$, QuickCommandsPopover);
  },
  update(realm, params) {
    if (params) {
      realm.pub(quickCommandsOptions$, params);
    }
  },
});
