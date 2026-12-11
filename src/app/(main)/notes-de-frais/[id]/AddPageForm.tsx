"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addExpenseReportPage } from "@/lib/actions/expenseReports";
import ScanButton from "@/components/expenseReports/ScanButton";

// Ajoute une page à un dossier déjà créé, tant qu'il est "en attente" —
// chaque capture (scan ou PDF) est envoyée tout de suite, pas besoin d'un
// bouton "Envoyer" séparé.
export default function AddPageForm({ reportId }: { reportId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function submitFile(file: File) {
    setError(null);
    const formData = new FormData();
    formData.set("reportId", reportId);
    formData.set("fichier", file);
    startTransition(async () => {
      try {
        await addExpenseReportPage(formData);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Échec de l'envoi");
      }
    });
  }

  function handlePdfChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) submitFile(file);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <ScanButton onCaptured={submitFile} disabled={pending} />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf"
          onChange={handlePdfChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => pdfInputRef.current?.click()}
          className="rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-50"
        >
          📄 Joindre un PDF
        </button>
        {pending && <span className="text-xs text-stone-400">Envoi…</span>}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
