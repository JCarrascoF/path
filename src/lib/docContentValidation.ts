import { fromMarkdown } from "mdast-util-from-markdown";
import { mdxFromMarkdown } from "mdast-util-mdx";
import { gfmStrikethroughFromMarkdown } from "mdast-util-gfm-strikethrough";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTaskListItemFromMarkdown } from "mdast-util-gfm-task-list-item";
import { mdxjs } from "micromark-extension-mdxjs";
import { gfmStrikethrough } from "micromark-extension-gfm-strikethrough";
import { gfmTable } from "micromark-extension-gfm-table";
import { gfmTaskListItem } from "micromark-extension-gfm-task-list-item";

export type DocContentValidationResult =
  | { ok: true }
  | { ok: false; error: string };

export const ALLOWED_JSX_HINT =
  'Only <Task cardId="..." /> and <Subdocs /> are supported. Wrap other <...> or {...} tokens in backticks (e.g. `<id>`) or escape < as \\<.';

type MdastNode = {
  type: string;
  name?: string | null;
  attributes?: Array<{ type: string; name?: string; value?: unknown }>;
  children?: MdastNode[];
};

function hasValidCardIdAttribute(node: MdastNode): boolean {
  if (!Array.isArray(node.attributes)) return false;
  return node.attributes.some(
    (attr) =>
      attr.type === "mdxJsxAttribute" &&
      attr.name === "cardId" &&
      typeof attr.value === "string" &&
      attr.value.trim().length > 0
  );
}

function findUnsupportedNodeError(node: MdastNode): string | null {
  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    const tagName = node.name ?? "(anonymous)";
    if (tagName === "Task") {
      if (!hasValidCardIdAttribute(node)) {
        return `Invalid <Task> component: missing non-empty string cardId attribute. ${ALLOWED_JSX_HINT}`;
      }
    } else if (tagName !== "Subdocs") {
      return `Unsupported JSX/HTML tag <${tagName}>. ${ALLOWED_JSX_HINT}`;
    }
  } else if (
    node.type === "mdxFlowExpression" ||
    node.type === "mdxTextExpression" ||
    node.type === "mdxjsEsm"
  ) {
    return `Unsupported MDX expression or import/export (${node.type}). ${ALLOWED_JSX_HINT}`;
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const err = findUnsupportedNodeError(child);
      if (err) return err;
    }
  }

  return null;
}

/**
 * Validates that `contentMdx` parses cleanly with the same MDX/GFM pipeline
 * used by `MarkdownEditor` and contains only supported JSX components
 * (`<Task cardId="..." />` and `<Subdocs />`).
 */
export function validateDocContentMdx(contentMdx: string): DocContentValidationResult {
  if (contentMdx.length === 0) return { ok: true };

  let tree: MdastNode;
  try {
    tree = fromMarkdown(contentMdx, {
      extensions: [mdxjs(), gfmStrikethrough(), gfmTable(), gfmTaskListItem()],
      mdastExtensions: [
        mdxFromMarkdown(),
        gfmStrikethroughFromMarkdown(),
        gfmTableFromMarkdown(),
        gfmTaskListItemFromMarkdown(),
      ],
    }) as unknown as MdastNode;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `Invalid MDX syntax: ${message}. ${ALLOWED_JSX_HINT}`,
    };
  }

  const unsupportedError = findUnsupportedNodeError(tree);
  if (unsupportedError) {
    return { ok: false, error: unsupportedError };
  }

  return { ok: true };
}
