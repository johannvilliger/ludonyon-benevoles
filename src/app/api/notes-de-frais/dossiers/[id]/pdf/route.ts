import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { formatDateOnly } from "@/lib/format";
import { expenseReportPageFilePath } from "@/lib/expenseReportStorage";
import { buildExpenseReportPdf } from "@/lib/expenseReportPdf";
import type { ExpenseReportStatus } from "@/lib/expenseReports";

export const dynamic = "force-dynamic";

const GENERE_LE_FORMATTER = new Intl.DateTimeFormat("fr-CH", {
  timeZone: "Europe/Zurich",
  day: "numeric",
  month: "long",
  year: "numeric",
});

// "Jean-Paul Dupont-Müller" -> "JEANPAULDUPONTMULLER" : utilisé dans le nom
// du fichier téléchargé, qui doit rester un nom de fichier simple (pas
// d'espaces ni d'accents).
function slugifyName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authUser = await requireUser();
  const { id } = await params;

  const [report, me] = await Promise.all([
    prisma.expenseReport.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        pages: { orderBy: { order: "asc" } },
      },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: authUser.id }, select: { isComptable: true } }),
  ]);
  if (!report) {
    return NextResponse.json({ error: "Dossier introuvable" }, { status: 404 });
  }

  const isOwner = report.userId === authUser.id || report.createdById === authUser.id;
  const canDownload = isOwner || me.isComptable;
  if (!canDownload) {
    return NextResponse.json({ error: "Dossier introuvable" }, { status: 404 });
  }

  const pdf = await buildExpenseReportPdf(
    {
      beneficiaire: report.user.name,
      createur: report.createdById !== report.userId ? report.createdBy.name : undefined,
      motif: report.motif,
      montant: report.montant.toString(),
      depenseDate: report.depenseDate ? formatDateOnly(report.depenseDate) : undefined,
      note: report.note,
      statut: report.statut as ExpenseReportStatus,
      envoyeLe: GENERE_LE_FORMATTER.format(report.createdAt),
      nbJustificatifs: report.pages.length,
    },
    report.pages.map((p) => ({ mimeType: p.mimeType, filePath: expenseReportPageFilePath(p.fileName) }))
  );

  const date = (report.depenseDate ?? report.createdAt).toISOString().slice(0, 10);
  const filename = `Note_de_frais_${slugifyName(report.user.name)}_${date}.pdf`;

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
