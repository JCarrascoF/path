import { prisma } from "@/lib/prisma";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const proposal = await prisma.tagReviewProposal.findUnique({
    where: { id },
  });

  if (!proposal) {
    return Response.json({ error: "Proposal not found" }, { status: 404 });
  }
  if (proposal.status !== "pending") {
    return Response.json({ error: "Proposal is not pending" }, { status: 409 });
  }

  await prisma.tagReviewProposal.update({
    where: { id },
    data: { status: "dismissed" },
  });

  return Response.json({ ok: true });
}
