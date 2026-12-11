"use client";

import { useEffect, useRef, useState } from "react";
import { preloadDocumentScanner, scanDocumentPhoto } from "./documentScanner";

// Bouton "Scanner un ticket" : ouvre directement l'appareil photo du
// téléphone (capture="environment"), détecte automatiquement la zone
// document sur la photo prise et corrige la perspective (voir
// documentScanner.ts), puis transmet le JPEG recadré via onCaptured.
// N'échoue jamais complètement : si la détection automatique ne trouve
// rien, la photo d'origine est transmise telle quelle.
export default function ScanButton({
  onCaptured,
  disabled,
}: {
  onCaptured: (file: File) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Précharge OpenCV.js dès l'affichage de ce bouton, pour que la
  // première photo prise n'attende pas le chargement du module (~qq Mo).
  useEffect(() => {
    preloadDocumentScanner();
  }, []);

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de reprendre une photo juste après
    if (!file) return;

    setProcessing(true);
    setError(null);
    try {
      const blob = await scanDocumentPhoto(file);
      const scanned = new File([blob], `ticket-${Date.now()}.jpg`, { type: "image/jpeg" });
      onCaptured(scanned);
    } catch (err) {
      console.error("Échec du scan, envoi de la photo brute :", err);
      const detail = err instanceof Error ? err.message : String(err);
      setError(`Détection automatique indisponible (${detail}), photo ajoutée telle quelle.`);
      // Repli : la photo telle quelle plutôt que de tout perdre.
      onCaptured(file);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        className="hidden"
      />
      <button
        type="button"
        disabled={disabled || processing}
        onClick={() => inputRef.current?.click()}
        className="rounded-lg border-2 border-black bg-brand-yellow px-4 py-2 text-sm font-semibold text-black transition hover:bg-brand-yellow-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        {processing ? "Analyse du ticket…" : "📷 Scanner un ticket"}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
