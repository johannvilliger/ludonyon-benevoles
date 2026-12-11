// Détection automatique de la zone "feuille" (ticket/document) sur une
// photo et correction de perspective — algorithme classique de scanner de
// document (niveaux de gris → flou → Canny → contours → plus grand
// quadrilatère), via OpenCV.js (@techstark/opencv-js, chargé dynamiquement
// côté client uniquement — gros module WASM, jamais dans le bundle
// principal). Repli sur la photo entière si aucun quadrilatère net n'est
// trouvé (mauvais contraste, ticket qui dépasse du cadre...), plutôt que
// de bloquer la capture.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- types OpenCV.js générés (mirada) peu pratiques à nommer précisément ici
type AnyCv = any;

let cvPromise: Promise<AnyCv> | null = null;

async function getCv(): Promise<AnyCv> {
  if (!cvPromise) {
    cvPromise = (async () => {
      const cvModule = (await import("@techstark/opencv-js")).default as
        | AnyCv
        | Promise<AnyCv>
        | { onRuntimeInitialized?: () => void; Mat?: unknown };
      if (cvModule instanceof Promise) return cvModule;
      const mod = cvModule as { onRuntimeInitialized?: () => void; Mat?: unknown };
      if (mod.Mat) return mod;
      await new Promise<void>((resolve) => {
        mod.onRuntimeInitialized = () => resolve();
      });
      return mod;
    })();
  }
  return cvPromise;
}

// Précharge OpenCV.js en arrière-plan (appelé dès l'ouverture de l'écran
// de capture, pour que le premier scan ne soit pas ralenti par le
// chargement du module).
export function preloadDocumentScanner(): void {
  void getCv();
}

type Point = { x: number; y: number };

function orderCorners(pts: Point[]): Point[] {
  const sum = (p: Point) => p.x + p.y;
  const diff = (p: Point) => p.y - p.x;
  const tl = pts.reduce((a, b) => (sum(a) < sum(b) ? a : b));
  const br = pts.reduce((a, b) => (sum(a) > sum(b) ? a : b));
  const tr = pts.reduce((a, b) => (diff(a) < diff(b) ? a : b));
  const bl = pts.reduce((a, b) => (diff(a) > diff(b) ? a : b));
  return [tl, tr, br, bl];
}

// Repère le plus grand quadrilatère plausible sur une version réduite de
// l'image (rapide), puis renvoie ses 4 coins remis à l'échelle de
// l'image d'origine (tl, tr, br, bl).
function findDocumentCorners(cv: AnyCv, src: AnyCv): Point[] | null {
  const maxDim = 1000;
  const scale = Math.min(1, maxDim / Math.max(src.cols, src.rows));
  const small = new cv.Mat();
  cv.resize(src, small, new cv.Size(Math.round(src.cols * scale), Math.round(src.rows * scale)));

  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  const dilated = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();

  cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
  cv.Canny(blurred, edges, 50, 150);
  cv.dilate(edges, dilated, kernel);
  cv.findContours(dilated, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

  let best: Point[] | null = null;
  let bestArea = 0;
  const minArea = small.cols * small.rows * 0.15;
  for (let i = 0; i < contours.size(); i++) {
    const cnt = contours.get(i);
    const area = cv.contourArea(cnt);
    if (area >= minArea && area > bestArea) {
      const peri = cv.arcLength(cnt, true);
      const approx = new cv.Mat();
      cv.approxPolyDP(cnt, approx, 0.02 * peri, true);
      if (approx.rows === 4) {
        bestArea = area;
        best = [];
        for (let j = 0; j < 4; j++) {
          best.push({ x: approx.data32S[j * 2], y: approx.data32S[j * 2 + 1] });
        }
      }
      approx.delete();
    }
    cnt.delete();
  }

  small.delete();
  gray.delete();
  blurred.delete();
  edges.delete();
  dilated.delete();
  kernel.delete();
  contours.delete();
  hierarchy.delete();

  if (!best) return null;
  return orderCorners(best).map((p) => ({ x: p.x / scale, y: p.y / scale }));
}

// Prend une photo (File image/*), détecte automatiquement la zone
// document et renvoie l'image recadrée/redressée en JPEG. N'échoue
// jamais : repli sur la photo d'origine (simplement réencodée) si aucun
// quadrilatère fiable n'est trouvé.
export async function scanDocumentPhoto(file: File): Promise<Blob> {
  const cv = (await getCv()) as AnyCv;
  const bitmap = await createImageBitmap(file);

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas non supporté");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const src = cv.imread(canvas);
  const corners =
    findDocumentCorners(cv, src) ??
    [
      { x: 0, y: 0 },
      { x: src.cols, y: 0 },
      { x: src.cols, y: src.rows },
      { x: 0, y: src.rows },
    ];

  const [tl, tr, br, bl] = corners;
  const widthA = Math.hypot(br.x - bl.x, br.y - bl.y);
  const widthB = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const maxWidth = Math.round(Math.max(widthA, widthB));
  const heightA = Math.hypot(tr.x - br.x, tr.y - br.y);
  const heightB = Math.hypot(tl.x - bl.x, tl.y - bl.y);
  const maxHeight = Math.round(Math.max(heightA, heightB));

  const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
    tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y,
  ]);
  const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0, 0, maxWidth, 0, maxWidth, maxHeight, 0, maxHeight,
  ]);
  const transform = cv.getPerspectiveTransform(srcTri, dstTri);
  const dst = new cv.Mat();
  cv.warpPerspective(src, dst, transform, new cv.Size(maxWidth, maxHeight));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = maxWidth;
  outCanvas.height = maxHeight;
  cv.imshow(outCanvas, dst);

  src.delete();
  dst.delete();
  transform.delete();
  srcTri.delete();
  dstTri.delete();

  return new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Échec de l'encodage de l'image"))),
      "image/jpeg",
      0.85
    );
  });
}
