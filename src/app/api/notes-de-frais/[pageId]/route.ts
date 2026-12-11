import { NextResponse } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { expenseReportPageFilePath } from "@/lib/expenseReportStorage";

// Un justificatif de note de frais n'est jamais servi par une URL statique :
// accès réservé à l'auteur·e de l'envoi (bénévole lui-même, ou membre du
// comité qui l'a créé pour lui) et aux comptables désigné·e·s — revérifié à
// chaque requête, pas seulement masqué côté affichage.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ pageId: string }> }
) {
  const user = await requireUser();
  const { pageId } = await params;

  const [page, me] = await Promise.all([
    prisma.expenseReportPage.findUnique({
      where: { id: pageId },
      include: { report: { select: { userId: true, createdById: true } } },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { isComptable: true } }),
  ]);
  if (!page) {
    return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  }

  const autorise =
    me.isComptable || page.report.userId === user.id || page.report.createdById === user.id;
  if (!autorise) {
    return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  }

  const filePath = expenseReportPageFilePath(page.fileName);
  let stats;
  try {
    stats = await stat(filePath);
  } catch {
    return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
  }

  const stream = createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Length": String(stats.size),
      "Content-Type": page.mimeType,
      "Cache-Control": "private, no-store",
    },
  });
}
