"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ScanButton from "./ScanButton";

// Accumule plusieurs justificatifs (photos scannées et/ou PDF) côté
// client avant l'envoi du formulaire — pour "ajouter plusieurs pages à un
// même dossier" avant de l'envoyer (voir la demande initiale du module).
// Synchronise la liste dans un <input type="file" multiple> cché via
// DataTransfer, pour que le <form action={...}> du parent les envoie
// normalement avec les autres champs.
export default function PagesCapture({ name }: { name: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Dérivé de `files`, pas un state séparé : l'effet ci-dessous ne sert
  // qu'au nettoyage (révoquer les anciennes URLs), jamais à un setState.
  const previews = useMemo(
    () => files.map((f) => (f.type === "application/pdf" ? "" : URL.createObjectURL(f))),
    [files]
  );
  useEffect(() => {
    return () => previews.forEach((u) => u && URL.revokeObjectURL(u));
  }, [previews]);

  useEffect(() => {
    if (!inputRef.current) return;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    inputRef.current.files = dt.files;
  }, [files]);

  function addFile(file: File) {
    setFiles((prev) => [...prev, file]);
  }

  function removeAt(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function handlePdfChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) addFile(file);
  }

  return (
    <div>
      <input ref={inputRef} type="file" name={name} multiple className="hidden" required={files.length === 0} />

      <div className="flex flex-wrap items-center gap-2">
        <ScanButton onCaptured={addFile} />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf"
          onChange={handlePdfChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => pdfInputRef.current?.click()}
          className="rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-600 hover:bg-stone-100"
        >
          📄 Joindre un PDF
        </button>
      </div>

      {files.length === 0 ? (
        <p className="mt-2 text-xs text-stone-400">
          Au moins un justificatif est requis — scannez un ticket ou joignez un PDF. Vous
          pouvez en ajouter plusieurs si ce sont les mêmes frais (ex. plusieurs pages d&rsquo;un
          même ticket).
        </p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {files.map((file, i) => (
            <li key={i} className="relative">
              {previews[i] ? (
                // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:), pas une image à optimiser
                <img
                  src={previews[i]}
                  alt={`Page ${i + 1}`}
                  className="h-24 w-20 rounded-lg border border-stone-200 object-cover"
                />
              ) : (
                <div className="flex h-24 w-20 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-500">
                  PDF
                </div>
              )}
              <button
                type="button"
                onClick={() => removeAt(i)}
                aria-label={`Retirer la page ${i + 1}`}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-stone-900 px-1.5 py-0.5 text-xs text-white hover:bg-red-600"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
