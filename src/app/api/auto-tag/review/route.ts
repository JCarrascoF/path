import { runDeferredAutoTagReview } from "@/lib/hazeAutoTag";

export async function POST() {
  const result = await runDeferredAutoTagReview();
  return Response.json(result);
}
