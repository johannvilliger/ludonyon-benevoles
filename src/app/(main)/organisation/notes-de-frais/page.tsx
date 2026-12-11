import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireComiteUser } from "@/lib/session";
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

// Consultation ouverte à tout le comité (statut, montant, motif) ; seul·e
// le/la comptable désigné·e peut télécharger les justificatifs et changer
// le statut — voir la page de détail (/notes-de-frais/[id]) qui applique
// cette règle.
export default async function OrganisationNotesDeFraisPage() {
  const user = await requireComiteUser();
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { isComptable: true } });

  const reports = await prisma.expenseReport.findMany({
    include: { user: { select: { name: true } }, pages: { select: { id: true } } },
    orderBy: [{ statut: "asc" }, { createdAt: "desc" }],
  });

  return (
    <div>
      <h1 className="text-lg font-medium text-stone-900">Notes de frais</h1>
      <p className="mt-1 text-sm text-stone-500">
        {me.isComptable
          ? "Vous êtes désigné·e comme comptable : vous pouvez télécharger les justificatifs et changer le statut d'un dossier."
          : "Consultation seule — le changement de statut et le téléchargement des justificatifs sont réservés au·à la comptable désigné·e (Espace organisation > Bénévoles)."}
      </p>

      {reports.length === 0 ? (
        <p className="mt-4 text-sm text-stone-400">Aucun dossier pour l&rsquo;instant.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {reports.map((r) => (
            <li key={r.id}>
              <Link
                href={`/notes-de-frais/${r.id}`}
                className="block rounded-xl border border-stone-200 bg-white p-4 transition hover:border-brand-blue"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-stone-900">
                    {r.motif} <span className="font-normal text-stone-400">— {r.user.name}</span>
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[r.statut as ExpenseReportStatus]}`}
                  >
                    {EXPENSE_REPORT_STATUS_LABELS[r.statut as ExpenseReportStatus]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-stone-500">
                  {formatChf(r.montant.toString())} · {r.pages.length} page
                  {r.pages.length > 1 ? "s" : ""} · envoyé le {formatDateOnly(r.createdAt)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
