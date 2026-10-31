import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = (body as { name?: unknown })?.name;
  if (typeof name !== "string" || name.trim().length === 0) {
    return Response.json({ error: "name is required" }, { status: 400 });
  }

  const project = await prisma.project.create({ data: { name: name.trim() } });
  return Response.json(project, { status: 201 });
}

export async function GET() {
  const projects = await prisma.project.findMany({
    select: { id: true, name: true, createdAt: true, updatedAt: true },
    orderBy: { createdAt: "asc" },
  });
  return Response.json(projects);
}
