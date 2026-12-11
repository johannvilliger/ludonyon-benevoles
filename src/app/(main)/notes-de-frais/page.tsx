import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { formatDateOnly } from "@/lib/format";
import {
  EXPENSE_REPORT_STATUS_LABELS,
  formatChf,
  type ExpenseReportStatus,
} from "@/lib/expenseReports";

const STATUS_BADGE: Record<ExpenseReportStatus, string> = {
  EN_ATTENTE: "bg-amber-100 text-amber-800",
  RECU: "bg-blue-100 text-blue-800",
  REMBOURSE: "bg-emerald-100 text-emerald-800",
};

export default async function NotesDeFraisPage() {
  const user = await requireUser();

  const reports = await prisma.expenseReport.findMany({
    where: { userId: user.id },
    include: { pages: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">Notes de frais</h1>
        <Link
          href="/notes-de-frais/nouveau"
          className="rounded-lg border-2 border-black bg-brand-yellow px-4 py-2 text-sm font-semibold text-black transition hover:bg-brand-yellow-dark"
        >
          + Nouveau dossier
        </Link>
      </div>

      {reports.length === 0 ? (
        <p className="mt-6 text-sm text-stone-400">Aucun dossier pour l&rsquo;instant.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {reports.map((r) => (
            <li key={r.id}>
              <Link
                href={`/notes-de-frais/${r.id}`}
                className="block rounded-xl border border-stone-200 bg-white p-4 transition hover:border-brand-blue"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-stone-900">{r.motif}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[r.statut as ExpenseReportStatus]}`}
                  >
                    {EXPENSE_REPORT_STATUS_LABELS[r.statut as ExpenseReportStatus]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-stone-500">
                  {formatChf(r.montant.toString())} · {r.pages.length} page
                  {r.pages.length > 1 ? "s" : ""} · envoyé le {formatDateOnly(r.createdAt)}
                  {r.createdById !== r.userId && " · créé par un·e autre"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
