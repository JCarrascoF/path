import { describe, it, expect } from "vitest";
import { deriveDocFromHaze, deriveTitleFromHaze } from "@/lib/hazeToDoc";

describe("deriveTitleFromHaze", () => {
  it("returns the first non-empty line, stripped of markdown", () => {
    expect(deriveTitleFromHaze("# hola mundo\nresto")).toBe("hola mundo");
    expect(deriveTitleFromHaze("**negrita**\nresto")).toBe("negrita");
    expect(deriveTitleFromHaze("> cita\nresto")).toBe("cita");
    expect(deriveTitleFromHaze("- item\nresto")).toBe("item");
    expect(deriveTitleFromHaze("- [ ] task\nresto")).toBe("task");
    expect(deriveTitleFromHaze("`code`\nresto")).toBe("code");
    expect(deriveTitleFromHaze("[texto](https://x)\nresto")).toBe("texto");
    expect(deriveTitleFromHaze("![alt](img.png)\nresto")).toBe("alt");
  });

  it("skips leading empty lines", () => {
    expect(deriveTitleFromHaze("\n\n  \nhola\nresto")).toBe("hola");
  });

  it("truncates at 100 chars with an ellipsis", () => {
    const long = "a".repeat(150);
    const title = deriveTitleFromHaze(long);
    expect(title).toBe(`${"a".repeat(100)}…`);
    expect(title!.length).toBe(101);
  });

  it("returns null for empty content", () => {
    expect(deriveTitleFromHaze("")).toBeNull();
    expect(deriveTitleFromHaze("\n\n  \n")).toBeNull();
  });

  it("returns null when the first line strips to nothing", () => {
    expect(deriveTitleFromHaze(">\nresto")).toBeNull();
    expect(deriveTitleFromHaze("### \nresto")).toBeNull();
  });
});

describe("deriveDocFromHaze", () => {
  it("returns Untitled and unchanged content for empty content", () => {
    expect(deriveDocFromHaze("")).toEqual({ title: "Untitled", contentMdx: "" });
    expect(deriveDocFromHaze("\n\n")).toEqual({ title: "Untitled", contentMdx: "\n\n" });
  });

  it("strips the first line from the body when it is not special", () => {
    const { title, contentMdx } = deriveDocFromHaze("hola\nmundo\n\nadiós");
    expect(title).toBe("hola");
    expect(contentMdx).toBe("mundo\n\nadiós");
  });

  it("keeps the full line in the body when truncated", () => {
    const long = "b".repeat(150);
    const { title, contentMdx } = deriveDocFromHaze(`${long}\nresto`);
    expect(title).toBe(`${"b".repeat(100)}…`);
    expect(contentMdx).toBe(`${long}\nresto`);
  });

  it("keeps the full line in the body for special blocks (image / JSX)", () => {
    const img = deriveDocFromHaze("![alt](img.png)\nresto");
    expect(img.title).toBe("alt");
    expect(img.contentMdx).toBe("![alt](img.png)\nresto");

    const jsx = deriveDocFromHaze("<Task id='1' />\nresto");
    expect(jsx.title).toBe("<Task id='1' />");
    expect(jsx.contentMdx).toBe("<Task id='1' />\nresto");
  });

  it("removes the first line and leading blank lines from the body", () => {
    const { title, contentMdx } = deriveDocFromHaze("título\n\n\ncuerpo\n");
    expect(title).toBe("título");
    expect(contentMdx).toBe("cuerpo\n");
  });

  it("keeps everything when only one line exists", () => {
    const { title, contentMdx } = deriveDocFromHaze("solo línea");
    expect(title).toBe("solo línea");
    expect(contentMdx).toBe("");
  });
});
