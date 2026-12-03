import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findUnique: vi.fn() },
    card: { findUnique: vi.fn() },
  },
}));

vi.mock("node:dns/promises", () => ({
  default: { lookup: vi.fn() },
}));

import dns from "node:dns/promises";
import type { Mock } from "vitest";
import { resolveExternalPreview } from "@/lib/linkPreviewServer";

const lookupMock = dns.lookup as unknown as Mock<
  (hostname: string, options: { all: true }) => Promise<{ address: string; family: number }[]>
>;

function htmlResponse(html: string): Response {
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function jsonResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function redirectResponse(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location },
  });
}

describe("resolveExternalPreview", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    lookupMock.mockReset();
    lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("parses title, og tags and favicon from HTML", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async () => htmlResponse(`
        <html><head>
          <title>Fallback Title</title>
          <meta property="og:title" content="OG Title" />
          <meta property="og:description" content="OG Description" />
          <meta property="og:image" content="/img/hero.png" />
          <link rel="icon" href="/favicon-32.png" />
        </head><body></body></html>
      `)
    );

    const preview = await resolveExternalPreview("https://www.example.com/parse");

    expect(preview.kind).toBe("external");
    expect(preview.domain).toBe("example.com");
    expect(preview.title).toBe("OG Title");
    expect(preview.description).toBe("OG Description");
    expect(preview.image).toBe("https://www.example.com/img/hero.png");
    expect(preview.favicon).toBe("https://www.example.com/favicon-32.png");
    expect(preview.url).toBe("https://www.example.com/parse");
  });

  it("uses <title> when no og:title exists", async () => {
    vi.mocked(fetch).mockResolvedValue(
      htmlResponse(`<html><head><title>Plain Title</title></head><body></body></html>`)
    );

    const preview = await resolveExternalPreview("https://example.com/plain");

    expect(preview.title).toBe("Plain Title");
  });

  it("rejects non-HTML responses", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse("{}"));

    await expect(resolveExternalPreview("https://example.com/json")).rejects.toThrow(
      "Non-HTML content type"
    );
  });

  it("rejects HTML without any usable title", async () => {
    vi.mocked(fetch).mockResolvedValue(
      htmlResponse(`<html><head></head><body>no title</body></html>`)
    );

    await expect(resolveExternalPreview("https://example.com/notitle")).rejects.toThrow(
      "No title found"
    );
  });

  it("rejects private/reserved IPs before any fetch", async () => {
    const fetchMock = vi.mocked(fetch);

    await expect(resolveExternalPreview("http://127.0.0.1/admin")).rejects.toThrow(
      "Blocked local or private host"
    );
    await expect(resolveExternalPreview("http://169.254.169.254/latest")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves repeat requests from cache without re-fetching", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async () => htmlResponse(`<html><head><title>Cached</title></head></html>`)
    );

    const first = await resolveExternalPreview("https://example.com/cache");
    const second = await resolveExternalPreview("https://example.com/cache");

    expect(first.title).toBe("Cached");
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("expires cache entries after the TTL", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async () => htmlResponse(`<html><head><title>Cached</title></head></html>`)
    );

    await resolveExternalPreview("https://example.com/ttl");

    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    await resolveExternalPreview("https://example.com/ttl");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("follows redirects and validates every hop", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock
      .mockResolvedValueOnce(redirectResponse("https://example.com/final"))
      .mockResolvedValueOnce(
        htmlResponse(`<html><head><title>Final</title></head></html>`)
      );

    const preview = await resolveExternalPreview("https://www.example.com/redirect-ok");

    expect(preview.title).toBe("Final");
    expect(preview.domain).toBe("example.com");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects a redirect to a private host before fetching it", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(redirectResponse("http://localhost:8080/admin"));

    await expect(resolveExternalPreview("https://example.com/redirect-private")).rejects.toThrow(
      "Blocked local or private host"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a redirect to a host resolving to a private IP", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(redirectResponse("https://internal.example.com/secret"));
    lookupMock.mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }]);
    lookupMock.mockResolvedValue([{ address: "192.168.1.10", family: 4 }]);

    await expect(resolveExternalPreview("https://example.com/redirect-ip")).rejects.toThrow(
      "Blocked private IP resolution"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws after 5 redirect hops", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(redirectResponse("https://example.com/loop"));

    await expect(resolveExternalPreview("https://example.com/loop")).rejects.toThrow(
      "Too many redirects"
    );
  });
});
