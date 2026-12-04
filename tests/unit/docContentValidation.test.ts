import { describe, expect, it } from "vitest";
import { validateDocContentMdx } from "@/lib/docContentValidation";

describe("validateDocContentMdx", () => {
  it("accepts empty content and standard GFM markdown", () => {
    expect(validateDocContentMdx("")).toEqual({ ok: true });
    expect(
      validateDocContentMdx(
        [
          "# Heading",
          "",
          "Paragraph with **bold**, *italic*, ~~strike~~, and [link](https://example.com).",
          "",
          "- [x] Done item",
          "- [ ] Open item",
          "",
          "| Col A | Col B |",
          "| --- | --- |",
          "| 1 | 2 |",
        ].join("\n")
      )
    ).toEqual({ ok: true });
  });

  it("accepts supported <Task> and <Subdocs /> components", () => {
    expect(validateDocContentMdx('<Task cardId="card_123" />')).toEqual({ ok: true });
    expect(validateDocContentMdx("<Subdocs />")).toEqual({ ok: true });
    expect(
      validateDocContentMdx('Intro\n\n<Task cardId="c1" />\n\n<Subdocs />')
    ).toEqual({ ok: true });
  });

  it("accepts angle brackets inside inline code, fenced code blocks, or escaped", () => {
    expect(validateDocContentMdx("Use `<id>` or `<br />` in code.")).toEqual({ ok: true });
    expect(validateDocContentMdx("```tsx\n<CustomTag foo={bar} />\n```")).toEqual({ ok: true });
    expect(validateDocContentMdx("Latency is \\<id> or < 1 día.")).toEqual({ ok: true });
  });

  it("rejects unclosed JSX-like tokens that break MDXEditor", () => {
    const res = validateDocContentMdx("Pass <id> as parameter");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("Invalid MDX syntax");
    }
  });

  it("rejects unsupported JSX/HTML tags like <br /> or <X></X>", () => {
    const brRes = validateDocContentMdx("Line 1<br />Line 2");
    expect(brRes.ok).toBe(false);
    if (!brRes.ok) {
      expect(brRes.error).toContain("<br>");
    }

    const customRes = validateDocContentMdx("<X>hello</X>");
    expect(customRes.ok).toBe(false);
    if (!customRes.ok) {
      expect(customRes.error).toContain("<X>");
    }
  });

  it("rejects <Task> without a non-empty string cardId", () => {
    expect(validateDocContentMdx("<Task />").ok).toBe(false);
    expect(validateDocContentMdx('<Task cardId="" />').ok).toBe(false);
    expect(validateDocContentMdx("<Task cardId={123} />").ok).toBe(false);
  });

  it("rejects MDX JS expressions and ESM statements", () => {
    expect(validateDocContentMdx("Value: {foo}").ok).toBe(false);
    expect(validateDocContentMdx("import x from 'y'").ok).toBe(false);
  });
});
