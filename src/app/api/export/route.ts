import JSZip from "jszip";
import { NextResponse } from "next/server";
import pkg from "../../../../package.json";
import { attachmentFileExists, readAttachmentFile } from "@/lib/attachments";
import { exportAllData } from "@/lib/data-portability";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format");

  if (format === "json") {
    const payload = await exportAllData(prisma, pkg.version, { includeAttachments: false });
    const datePart = payload.exportedAt.slice(0, 10);
    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Content-Disposition": `attachment; filename="path-export-${datePart}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const payload = await exportAllData(prisma, pkg.version, { includeAttachments: true });
  const datePart = payload.exportedAt.slice(0, 10);

  const zip = new JSZip();
  zip.file("data.json", JSON.stringify(payload, null, 2));
  const attachmentsFolder = zip.folder("attachments");
  for (const att of payload.data.attachments ?? []) {
    if (await attachmentFileExists(att.storageKey)) {
      const buf = await readAttachmentFile(att.storageKey);
      attachmentsFolder?.file(att.storageKey, buf);
    }
  }

  const zipBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

  return new Response(new Uint8Array(zipBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="path-export-${datePart}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
