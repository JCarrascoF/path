import { runDeferredAutoTagReview } from "@/lib/hazeAutoTag";

export async function POST(req: Request) {
  let includeUntagged = false;
  let asyncHazeQueue = false;
  try {
    const text = await req.text();
    if (text.trim()) {
      const body = JSON.parse(text) as {
        includeUntagged?: unknown;
        asyncHazeQueue?: unknown;
      };
      includeUntagged = body.includeUntagged === true;
      asyncHazeQueue = body.asyncHazeQueue === true;
    }
  } catch {
    // Ignore malformed/empty body and run default review.
  }

  const result = await runDeferredAutoTagReview({
    includeUntagged,
    asyncHazeQueue,
  });
  return Response.json(result);
}
