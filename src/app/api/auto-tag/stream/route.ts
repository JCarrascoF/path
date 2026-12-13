import { ensureAutoTagConfigLoaded } from "@/lib/decisionModel";
import { getAutoTagStatus, subscribeAutoTagStatus } from "@/lib/hazeAutoTag";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureAutoTagConfigLoaded();
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let keepAlive: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = () => {
        try {
          const payload = `data: ${JSON.stringify(getAutoTagStatus())}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          // Stream already closed.
        }
      };

      send();
      unsubscribe = subscribeAutoTagStatus(send);
      keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          // Stream already closed.
        }
      }, 25_000);

      req.signal.addEventListener("abort", () => {
        unsubscribe?.();
        if (keepAlive) clearInterval(keepAlive);
        try {
          controller.close();
        } catch {
          // Stream already closed.
        }
      });
    },
    cancel() {
      unsubscribe?.();
      if (keepAlive) clearInterval(keepAlive);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
