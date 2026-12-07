import { describe, expect, it } from "vitest";
import { looksEscaped, looksLikeMarkdown, unescapeMarkdown } from "@/lib/normalizePastedMarkdown";

const ESCAPED_DOC_FIXTURE = [
  "\\# Arquitectura de Path",
  "",
  "Resumen de \\*\\*Ground\\*\\* y \\*Haze\\*:",
  "",
  "\\- Primer punto con \\[enlace\\](https://example.com/docs\\#sec)",
  "\\- Segundo punto con \\`inline code\\`",
  "",
  "\\---",
  "",
  "\\| Módulo \\| Estado \\|",
  "\\| \\--- \\| \\--- \\|",
  "\\| Ground \\| Activo \\|",
].join("\n");

const CLEAN_DOC_EXPECTED = [
  "# Arquitectura de Path",
  "",
  "Resumen de **Ground** y *Haze*:",
  "",
  "- Primer punto con [enlace](https://example.com/docs#sec)",
  "- Segundo punto con `inline code`",
  "",
  "---",
  "",
  "| Módulo | Estado |",
  "| --- | --- |",
  "| Ground | Activo |",
].join("\n");

describe("normalizePastedMarkdown", () => {
  describe("looksEscaped", () => {
    it("detects escaped Markdown documents", () => {
      expect(looksEscaped(ESCAPED_DOC_FIXTURE)).toBe(true);
      expect(looksEscaped("\\# Title\n\\- Item 1\n\\- Item 2")).toBe(true);
      expect(looksEscaped("\\*\\*bold\\*\\* and \\*italic\\*")).toBe(true);
    });

    it("ignores normal Markdown, Windows paths, regexes, and isolated backslashes", () => {
      expect(looksEscaped("")).toBe(false);
      expect(looksEscaped("# Clean heading\n\n- item 1\n- item 2")).toBe(false);
      expect(looksEscaped("Windows path: C:\\Users\\j\\Documents\\notes.md")).toBe(false);
      expect(looksEscaped("Regex: \\d+\\s+\\w+ and \\n\\t")).toBe(false);
      expect(looksEscaped("Single escaped \\# heading")).toBe(false);
      expect(looksEscaped("Comparison a \\< b and c \\> d")).toBe(false);
    });

    it("ignores escapes inside fenced code blocks", () => {
      const codeOnly = [
        "# Normal heading",
        "",
        "```bash",
        "echo \\# not-a-heading \\*\\*escaped\\*\\* \\--- \\|",
        "```",
      ].join("\n");
      expect(looksEscaped(codeOnly)).toBe(false);
    });
  });

  describe("unescapeMarkdown", () => {
    it("unescapes Markdown punctuation cleanly in a single pass", () => {
      expect(unescapeMarkdown(ESCAPED_DOC_FIXTURE)).toBe(CLEAN_DOC_EXPECTED);
    });

    it("handles double backslashes without over-unescaping", () => {
      expect(unescapeMarkdown("\\\\# literal hash and \\# heading")).toBe(
        "\\# literal hash and # heading"
      );
      expect(unescapeMarkdown("C:\\\\Users\\\\j")).toBe("C:\\Users\\j");
    });

    it("preserves \\n, \\t, and regex character classes", () => {
      expect(unescapeMarkdown("Regex \\d+\\s+\\w+ and \\n\\t")).toBe(
        "Regex \\d+\\s+\\w+ and \\n\\t"
      );
    });

    it("compacts GFM table rows separated by blank lines", () => {
      const input = [
        "\\| Módulo \\| Estado \\|",
        "",
        "\\| \\--- \\| \\--- \\|",
        "",
        "\\| Ground \\| Activo \\|",
      ].join("\n");
      expect(unescapeMarkdown(input)).toBe(
        ["| Módulo | Estado |", "| --- | --- |", "| Ground | Activo |"].join("\n")
      );
    });

    it("preserves content inside fenced code blocks", () => {
      const input = [
        "\\# Heading",
        "",
        "```ts",
        "const re = /\\*\\*foo\\*\\*/;",
        "```",
      ].join("\n");
      expect(unescapeMarkdown(input)).toBe(
        ["# Heading", "", "```ts", "const re = /\\*\\*foo\\*\\*/;", "```"].join("\n")
      );
    });
  });
});

describe("compactTableBlocks fence preservation", () => {
  it("does not compact table rows inside fenced code blocks", () => {
    const input = [
      "```",
      "| a | b |",
      "",
      "| --- | --- |",
      "",
      "| c | d |",
      "```",
    ].join("\n");
    expect(unescapeMarkdown(input)).toBe(input);
  });

  it("keeps blank lines before a non-table line", () => {
    const input = [
      "\\| a \\| b \\|",
      "",
      "not a table",
    ].join("\n");
    expect(unescapeMarkdown(input)).toBe(
      ["| a | b |", "", "not a table"].join("\n")
    );
  });
});

describe("looksLikeMarkdown", () => {
  it("detects unescaped Markdown with headings and paragraphs", () => {
    const md = [
      "# Project/task/ideas manager",
      "",
      "## gestión de nube de ideas",
      "",
      "app que permite input simple y rápido de notas.",
    ].join("\n");
    expect(looksLikeMarkdown(md)).toBe(true);
  });

  it("detects lists, fenced code blocks, and heading + inline formatting", () => {
    expect(looksLikeMarkdown("- item 1\n- item 2")).toBe(true);
    expect(looksLikeMarkdown("```ts\nconst x = 1;\n```")).toBe(true);
    expect(looksLikeMarkdown("# Title\n\nSome **bold** text")).toBe(true);
  });

  it("returns false for isolated # comments, shebang scripts, plain prose, and escaped Markdown", () => {
    expect(looksLikeMarkdown("# just a single comment")).toBe(false);
    expect(looksLikeMarkdown("#!/bin/bash\n# Step 1\n# Step 2\necho hi")).toBe(false);
    expect(looksLikeMarkdown("Plain paragraph without any markdown syntax.")).toBe(false);
    expect(looksLikeMarkdown(ESCAPED_DOC_FIXTURE)).toBe(false);
  });
});
