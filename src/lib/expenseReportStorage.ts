import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";

// Hors public/ volontairement (justificatifs de notes de frais, parfois
// nominatifs) : jamais atteignable par une simple URL statique — voir
// api/notes-de-frais/[pageId], qui vérifie le rôle avant de streamer le
// fichier.
const STORAGE_DIR = path.join(process.cwd(), "storage", "notes-frais");

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

export const MAX_PAGE_SIZE = 15 * 1024 * 1024; // 15 Mo (photo scannée ou PDF)

export function isAllowedExpenseReportFileType(mimeType: string): boolean {
  return mimeType in ALLOWED_TYPES;
}

export async function saveExpenseReportPage(reportId: string, file: File): Promise<string> {
  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    throw new Error("Format de fichier non supporté (JPEG, PNG ou PDF uniquement)");
  }
  if (file.size > MAX_PAGE_SIZE) {
    throw new Error("Fichier trop volumineux (15 Mo maximum)");
  }

  await mkdir(STORAGE_DIR, { recursive: true });
  const filename = `${reportId}-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(STORAGE_DIR, filename), buffer);
  return filename;
}

export async function deleteExpenseReportPage(filename: string): Promise<void> {
  try {
    await unlink(path.join(STORAGE_DIR, filename));
  } catch {
    // fichier déjà absent : rien à faire
  }
}

export function expenseReportPageFilePath(filename: string): string {
  return path.join(STORAGE_DIR, filename);
}
