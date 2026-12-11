// Notes de frais (Espace organisation > Notes de frais, et /notes-de-frais
// côté bénévole) : constantes partagées serveur/client.

export const EXPENSE_REPORT_STATUSES = ["EN_ATTENTE", "RECU", "REMBOURSE"] as const;
export type ExpenseReportStatus = (typeof EXPENSE_REPORT_STATUSES)[number];

export const EXPENSE_REPORT_STATUS_LABELS: Record<ExpenseReportStatus, string> = {
  EN_ATTENTE: "En attente",
  RECU: "Reçu",
  REMBOURSE: "Remboursé",
};

export function isValidExpenseReportStatus(value: string): value is ExpenseReportStatus {
  return (EXPENSE_REPORT_STATUSES as readonly string[]).includes(value);
}

export function formatChf(montant: number | string): string {
  const n = typeof montant === "string" ? Number(montant) : montant;
  return `${n.toFixed(2)} CHF`;
}
