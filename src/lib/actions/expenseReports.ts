"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { sendPushToUsers } from "@/lib/push";
import {
  saveExpenseReportPage,
  deleteExpenseReportPage,
  isAllowedExpenseReportFileType,
} from "@/lib/expenseReportStorage";
import { isValidExpenseReportStatus, formatChf } from "@/lib/expenseReports";

const LIST_PATH = "/notes-de-frais";
const ORG_PATH = "/organisation/notes-de-frais";

async function requireComptable() {
  const user = await requireUser();
  const row = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { isComptable: true },
  });
  if (!row.isComptable) throw new Error("Réservé aux comptables désigné·e·s");
  return user;
}

async function notifyComptablesOfNewExpenseReport(
  motif: string,
  montant: number,
  submitterName: string
) {
  const comptables = await prisma.user.findMany({
    where: { active: true, isComptable: true },
    select: { id: true, name: true },
  });
  if (comptables.length === 0) return;

  const title = "Nouvelle note de frais";
  const body = `${submitterName} a envoyé une note de frais : ${motif} (${formatChf(montant)})`;

  await sendPushToUsers(
    comptables.map((c) => c.id),
    { title, body, url: ORG_PATH }
  );
  await prisma.pushNotificationLog.create({
    data: {
      category: "EXPENSE_REPORT",
      title,
      body,
      recipients: comptables.length,
      recipientNames: comptables.map((c) => c.name).join(", "),
      authorName: submitterName,
    },
  });
}

const createSchema = z.object({
  motif: z.string().trim().min(1, "Le motif est requis").max(200),
  montant: z.coerce.number().positive("Le montant doit être supérieur à 0").max(99999999.99),
  depenseDate: z.string().trim().optional(),
  note: z.string().trim().max(2000).optional(),
  pourUserId: z.string().trim().optional(),
});

// Un·e bénévole envoie toujours pour lui-même ; un membre du comité peut
// désigner quelqu'un d'autre (pourUserId) — voir la demande initiale du
// module. Au moins un fichier justificatif est requis à la création.
export async function createExpenseReport(formData: FormData) {
  const user = await requireUser();

  const parsed = createSchema.safeParse({
    motif: formData.get("motif"),
    montant: formData.get("montant"),
    depenseDate: formData.get("depenseDate") || undefined,
    note: formData.get("note") || undefined,
    pourUserId: formData.get("pourUserId") || undefined,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Champs invalides");
  }

  const targetUserId =
    user.role === "COMITE" && parsed.data.pourUserId ? parsed.data.pourUserId : user.id;
  if (targetUserId !== user.id) {
    const target = await prisma.user.findUnique({ where: { id: targetUserId }, select: { active: true } });
    if (!target || !target.active) throw new Error("Bénévole introuvable ou archivé");
  }

  const files = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) {
    throw new Error("Au moins un justificatif (photo ou PDF) est requis");
  }
  for (const file of files) {
    if (!isAllowedExpenseReportFileType(file.type)) {
      throw new Error("Format de fichier non supporté (JPEG, PNG ou PDF uniquement)");
    }
  }

  const report = await prisma.expenseReport.create({
    data: {
      userId: targetUserId,
      createdById: user.id,
      motif: parsed.data.motif,
      montant: parsed.data.montant,
      depenseDate: parsed.data.depenseDate ? new Date(parsed.data.depenseDate) : null,
      note: parsed.data.note || null,
    },
  });

  let order = 0;
  for (const file of files) {
    const fileName = await saveExpenseReportPage(report.id, file);
    await prisma.expenseReportPage.create({
      data: { reportId: report.id, fileName, mimeType: file.type, order: order++ },
    });
  }

  await notifyComptablesOfNewExpenseReport(
    parsed.data.motif,
    parsed.data.montant,
    user.name ?? "Quelqu'un"
  );

  revalidatePath(LIST_PATH);
  revalidatePath(ORG_PATH);
  redirect(`${LIST_PATH}/${report.id}`);
}

// Autorisé tant que le dossier est encore "EN_ATTENTE", pour l'auteur·e de
// l'envoi (bénévole lui-même, ou membre du comité qui l'a créé pour lui) —
// jamais pour le/la bénévole concerné·e si ce n'est pas la même personne.
async function requireEditableReport(reportId: string, userId: string) {
  const report = await prisma.expenseReport.findUnique({ where: { id: reportId } });
  if (!report) throw new Error("Dossier introuvable");
  if (report.createdById !== userId && report.userId !== userId) {
    throw new Error("Vous n'êtes pas autorisé·e à modifier ce dossier");
  }
  if (report.statut !== "EN_ATTENTE") {
    throw new Error("Ce dossier n'est plus modifiable (déjà traité par le comptable)");
  }
  return report;
}

export async function addExpenseReportPage(formData: FormData) {
  const user = await requireUser();
  const reportId = String(formData.get("reportId") ?? "");
  const report = await requireEditableReport(reportId, user.id);

  const file = formData.get("fichier");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Aucun fichier sélectionné");
  }
  if (!isAllowedExpenseReportFileType(file.type)) {
    throw new Error("Format de fichier non supporté (JPEG, PNG ou PDF uniquement)");
  }

  const count = await prisma.expenseReportPage.count({ where: { reportId: report.id } });
  const fileName = await saveExpenseReportPage(report.id, file);
  await prisma.expenseReportPage.create({
    data: { reportId: report.id, fileName, mimeType: file.type, order: count },
  });

  revalidatePath(`${LIST_PATH}/${report.id}`);
}

export async function removeExpenseReportPage(formData: FormData) {
  const user = await requireUser();
  const pageId = String(formData.get("pageId") ?? "");

  const page = await prisma.expenseReportPage.findUnique({ where: { id: pageId } });
  if (!page) throw new Error("Page introuvable");
  await requireEditableReport(page.reportId, user.id);

  await prisma.expenseReportPage.delete({ where: { id: pageId } });
  await deleteExpenseReportPage(page.fileName);

  revalidatePath(`${LIST_PATH}/${page.reportId}`);
}

const updateSchema = z.object({
  motif: z.string().trim().min(1, "Le motif est requis").max(200),
  montant: z.coerce.number().positive("Le montant doit être supérieur à 0").max(99999999.99),
  depenseDate: z.string().trim().optional(),
  note: z.string().trim().max(2000).optional(),
});

export async function updateExpenseReportDetails(formData: FormData) {
  const user = await requireUser();
  const reportId = String(formData.get("reportId") ?? "");
  await requireEditableReport(reportId, user.id);

  const parsed = updateSchema.safeParse({
    motif: formData.get("motif"),
    montant: formData.get("montant"),
    depenseDate: formData.get("depenseDate") || undefined,
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Champs invalides");
  }

  await prisma.expenseReport.update({
    where: { id: reportId },
    data: {
      motif: parsed.data.motif,
      montant: parsed.data.montant,
      depenseDate: parsed.data.depenseDate ? new Date(parsed.data.depenseDate) : null,
      note: parsed.data.note || null,
    },
  });

  revalidatePath(`${LIST_PATH}/${reportId}`);
}

// Réservé aux comptables désigné·e·s (voir requireComptable) — un membre
// du comité qui n'est pas comptable peut consulter la liste mais pas
// changer le statut.
export async function changeExpenseReportStatus(formData: FormData) {
  const comptable = await requireComptable();
  const reportId = String(formData.get("reportId") ?? "");
  const statut = String(formData.get("statut") ?? "");
  if (!isValidExpenseReportStatus(statut)) throw new Error("Statut invalide");

  await prisma.expenseReport.update({
    where: { id: reportId },
    data: { statut, statutChangedAt: new Date(), statutChangedById: comptable.id },
  });

  revalidatePath(ORG_PATH);
  revalidatePath(`${LIST_PATH}/${reportId}`);
}
