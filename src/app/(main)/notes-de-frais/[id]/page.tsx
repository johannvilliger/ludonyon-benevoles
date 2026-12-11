import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import {
  EXPENSE_REPORT_STATUSES,
  EXPENSE_REPORT_STATUS_LABELS,
  formatChf,
  type ExpenseReportStatus,
} from "@/lib/expenseReports";
import {
  updateExpenseReportDetails,
  removeExpenseReportPage,
  changeExpenseReportStatus,
} from "@/lib/actions/expenseReports";
import AddPageForm from "./AddPageForm";
import SaveButton from "@/components/SaveButton";

const CHAMP =
  "mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue";

// Format attendu par <input type="date">.
function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default async function NoteDeFraisDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
  if (!report) notFound();

  const isOwner = report.userId === authUser.id || report.createdById === authUser.id;
  const isComiteViewer = authUser.role === "COMITE";
  if (!isOwner && !me.isComptable && !isComiteViewer) notFound();

  const canEdit = isOwner && report.statut === "EN_ATTENTE";
  const canDownload = isOwner || me.isComptable;

  return (
    <div className="max-w-md">
      <Link href="/notes-de-frais" className="text-sm text-brand-blue hover:underline">
        ← Retour aux notes de frais
      </Link>

      <div className="mt-2 flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-stone-900">{report.motif}</h1>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
            report.statut === "EN_ATTENTE"
              ? "bg-amber-100 text-amber-800"
              : report.statut === "RECU"
                ? "bg-blue-100 text-blue-800"
                : "bg-emerald-100 text-emerald-800"
          }`}
        >
          {EXPENSE_REPORT_STATUS_LABELS[report.statut as ExpenseReportStatus]}
        </span>
      </div>
      <p className="mt-1 text-sm text-stone-500">
        {report.user.name}
        {report.createdById !== report.userId && ` · créé par ${report.createdBy.name}`} · envoyé
        le {formatDateTime(report.createdAt)}
      </p>

      {me.isComptable && (
        <form action={changeExpenseReportStatus} className="mt-4 flex items-center gap-2">
          <input type="hidden" name="reportId" value={report.id} />
          <select name="statut" defaultValue={report.statut} className={`${CHAMP} mt-0 w-auto`}>
            {EXPENSE_REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {EXPENSE_REPORT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <SaveButton className="rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-60">
            Mettre à jour le statut
          </SaveButton>
        </form>
      )}

      {canEdit ? (
        <form action={updateExpenseReportDetails} className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-white p-4">
          <input type="hidden" name="reportId" value={report.id} />
          <div>
            <label className="block text-sm font-medium text-stone-700">Motif</label>
            <input type="text" name="motif" required maxLength={200} defaultValue={report.motif} className={CHAMP} />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium text-stone-700">Montant (CHF)</label>
              <input
                type="number"
                name="montant"
                required
                min="0.01"
                step="0.01"
                defaultValue={report.montant.toString()}
                className={CHAMP}
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-stone-700">Date de la dépense</label>
              <input
                type="date"
                name="depenseDate"
                defaultValue={report.depenseDate ? toDateInputValue(report.depenseDate) : ""}
                className={CHAMP}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">Note</label>
            <textarea name="note" rows={2} maxLength={2000} defaultValue={report.note ?? ""} className={CHAMP} />
          </div>
          <SaveButton className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-60" />
        </form>
      ) : (
        <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-700">
          <p>
            <strong>{formatChf(report.montant.toString())}</strong>
            {report.depenseDate && ` · dépense du ${formatDateOnly(report.depenseDate)}`}
          </p>
          {report.note && <p className="mt-1 whitespace-pre-wrap text-stone-600">{report.note}</p>}
        </div>
      )}

      {canDownload && report.pages.length > 0 && (
        <a
          href={`/api/notes-de-frais/dossiers/${report.id}/pdf`}
          className="mt-4 inline-block rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100"
        >
          📄 Télécharger le dossier (PDF)
        </a>
      )}

      <h2 className="mt-6 text-sm font-semibold text-stone-900">
        Justificatifs ({report.pages.length})
      </h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {report.pages.map((p, i) => (
          <li key={p.id} className="relative">
            {canDownload ? (
              <a href={`/api/notes-de-frais/${p.id}`} target="_blank" rel="noopener noreferrer">
                <PageThumbnail mimeType={p.mimeType} index={i} />
              </a>
            ) : (
              <PageThumbnail mimeType={p.mimeType} index={i} />
            )}
            {canEdit && (
              <form action={removeExpenseReportPage} className="absolute -right-1.5 -top-1.5">
                <input type="hidden" name="pageId" value={p.id} />
                <button
                  type="submit"
                  aria-label={`Retirer la page ${i + 1}`}
                  className="rounded-full bg-stone-900 px-1.5 py-0.5 text-xs text-white hover:bg-red-600"
                >
                  ✕
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>

      {canEdit && (
        <div className="mt-3">
          <AddPageForm reportId={report.id} />
        </div>
      )}
    </div>
  );
}

function PageThumbnail({ mimeType, index }: { mimeType: string; index: number }) {
  return (
    <div className="flex h-24 w-20 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-500">
      {mimeType === "application/pdf" ? "PDF" : `Page ${index + 1}`}
    </div>
  );
}
