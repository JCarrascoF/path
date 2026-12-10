import { prisma } from "@/lib/prisma";
import { findTagIgnoreCase, mergeTagsInTx, TagMergeError, validateTagName } from "@/app/api/tags/lib";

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

  try {
    await prisma.$transaction(async (tx) => {
      if (proposal.kind === "merge") {
        if (!proposal.targetTagId) {
          throw new TagMergeError("Proposal missing targetTagId", 400);
        }
        await mergeTagsInTx(tx, proposal.sourceTagId, proposal.targetTagId);
        return;
      }

      if (proposal.kind === "rename") {
        const validation = validateTagName(proposal.suggestedName);
        if (!validation.ok) {
          throw new TagMergeError(validation.error, 400);
        }
        const collision = await findTagIgnoreCase(validation.name);
        if (collision && collision.id !== proposal.sourceTagId) {
          throw new TagMergeError("Tag name already exists", 409);
        }
        await tx.tag.update({
          where: { id: proposal.sourceTagId },
          data: { name: validation.name },
        });
        await tx.tagReviewProposal.delete({ where: { id: proposal.id } });
        return;
      }

      if (proposal.kind === "delete") {
        await tx.tag.delete({ where: { id: proposal.sourceTagId } });
      }
    });

    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof TagMergeError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
