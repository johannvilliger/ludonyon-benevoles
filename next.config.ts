import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Pas de "sharp" installé sur l'hébergement (pas nécessaire pour ce
    // volume de trafic) : on sert les images telles quelles plutôt que de
    // les faire passer par l'optimiseur serveur de Next.
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      // Relevé pour les enregistrements audio des séances comité (jusqu'à
      // ~200 Mo, voir MAX_RECORDING_SIZE dans recordingStorage.ts) ; les
      // photos, bien plus petites, restent inchangées (redimensionnées
      // côté navigateur, voir resizeImage.ts).
      bodySizeLimit: "220mb",
    },
    // Par défaut, Next.js (proxy.ts, ex-middleware) ne tamponne que les 10
    // premiers Mo du corps d'une requête avant de la transmettre à la route
    // — ce qui tronquait silencieusement l'envoi de plusieurs photos de
    // justificatifs sur /notes-de-frais. On aligne cette limite sur celle
    // des server actions ci-dessus.
    proxyClientMaxBodySize: "220mb",
  },
  turbopack: {
    resolveAlias: {
      // @techstark/opencv-js (scanner de notes de frais, chargé
      // dynamiquement côté client uniquement — voir documentScanner.ts)
      // référence `require("fs")` derrière un `if (ENVIRONMENT_IS_NODE)`
      // qui n'est jamais vrai dans un navigateur, mais Turbopack tente
      // quand même de résoudre "fs" pour le bundle client et échoue (pas
      // de polyfill fs pour le navigateur). Un module vide suffit : ce
      // chemin n'est de toute façon jamais exécuté côté client.
      fs: { browser: "./src/lib/emptyBrowserModule.js" },
    },
  },
};

export default nextConfig;
