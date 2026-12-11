import { readFile } from "fs/promises";
import { Document, Page, View, Text, Image, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import { LOGO_LUDOTHEQUE_BASE64 } from "@/lib/logoLudothequeBase64";
import { EXPENSE_REPORT_STATUS_LABELS, formatChf, type ExpenseReportStatus } from "@/lib/expenseReports";

const LOGO_SRC = `data:image/png;base64,${LOGO_LUDOTHEQUE_BASE64}`;

const styles = StyleSheet.create({
  page: { padding: 56, fontSize: 11, fontFamily: "Helvetica", color: "#1c1917" },
  header: { marginBottom: 32 },
  logo: { width: 180, height: 50 },
  orgSubtitle: { fontSize: 10, color: "#78716c", marginTop: 6 },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 20 },
  table: { marginTop: 8, borderTop: "1pt solid #e7e5e4" },
  tableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottom: "1pt solid #e7e5e4",
  },
  label: { color: "#78716c" },
  note: { marginTop: 20, lineHeight: 1.5 },
  footer: {
    position: "absolute",
    bottom: 32,
    left: 56,
    right: 56,
    fontSize: 8,
    color: "#a8a29e",
    textAlign: "center",
  },
});

export type ExpenseReportPdfData = {
  beneficiaire: string;
  createur?: string; // si différent du bénéficiaire (créé par le comité pour quelqu'un d'autre)
  motif: string;
  montant: string; // Decimal.toString()
  depenseDate?: string; // déjà formatée, ex. "11 décembre 2026"
  note?: string | null;
  statut: ExpenseReportStatus;
  envoyeLe: string; // déjà formatée
  nbJustificatifs: number;
};

function CoverDocument({ data }: { data: ExpenseReportPdfData }) {
  return (
    <Document title={`Note de frais — ${data.beneficiaire}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image ici vient de @react-pdf/renderer, pas une balise HTML */}
          <Image src={LOGO_SRC} style={styles.logo} />
          <Text style={styles.orgSubtitle}>Note de frais</Text>
        </View>

        <Text style={styles.title}>{data.motif}</Text>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={styles.label}>Bénéficiaire</Text>
            <Text>{data.beneficiaire}</Text>
          </View>
          {data.createur && (
            <View style={styles.tableRow}>
              <Text style={styles.label}>Créé par</Text>
              <Text>{data.createur}</Text>
            </View>
          )}
          <View style={styles.tableRow}>
            <Text style={styles.label}>Montant</Text>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{formatChf(data.montant)}</Text>
          </View>
          {data.depenseDate && (
            <View style={styles.tableRow}>
              <Text style={styles.label}>Date de la dépense</Text>
              <Text>{data.depenseDate}</Text>
            </View>
          )}
          <View style={styles.tableRow}>
            <Text style={styles.label}>Statut</Text>
            <Text>{EXPENSE_REPORT_STATUS_LABELS[data.statut]}</Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={styles.label}>Envoyé le</Text>
            <Text>{data.envoyeLe}</Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={styles.label}>Justificatifs</Text>
            <Text>
              {data.nbJustificatifs} page{data.nbJustificatifs > 1 ? "s" : ""} (voir suite du
              document)
            </Text>
          </View>
        </View>

        {data.note && (
          <View style={styles.note}>
            <Text style={styles.label}>Note</Text>
            <Text style={{ marginTop: 4 }}>{data.note}</Text>
          </View>
        )}

        <Text style={styles.footer}>Document généré automatiquement par l&rsquo;espace bénévoles.</Text>
      </Page>
    </Document>
  );
}

export type ExpenseReportPdfPage = { mimeType: string; filePath: string };

// Assemble un seul PDF : page de garde (générée ci-dessus) puis chaque
// justificatif dans l'ordre d'envoi. Les photos (JPEG/PNG) sont intégrées
// comme pages image ; les PDF joints tels quels sont fusionnés page par
// page (pas de conversion possible via @react-pdf/renderer, qui ne sait
// que dessiner, pas réinterpréter un PDF existant — d'où pdf-lib ici).
export async function buildExpenseReportPdf(
  data: ExpenseReportPdfData,
  pages: ExpenseReportPdfPage[]
): Promise<Buffer> {
  const coverBuffer = await renderToBuffer(<CoverDocument data={data} />);

  const finalDoc = await PDFDocument.create();
  const coverDoc = await PDFDocument.load(coverBuffer);
  const coverPages = await finalDoc.copyPages(coverDoc, coverDoc.getPageIndices());
  coverPages.forEach((p) => finalDoc.addPage(p));

  const A4_WIDTH = 595.28;
  const A4_HEIGHT = 841.89;
  const MARGIN = 28;

  for (const page of pages) {
    const bytes = await readFile(page.filePath);
    if (page.mimeType === "application/pdf") {
      const srcDoc = await PDFDocument.load(bytes);
      const copied = await finalDoc.copyPages(srcDoc, srcDoc.getPageIndices());
      copied.forEach((p) => finalDoc.addPage(p));
      continue;
    }

    const image =
      page.mimeType === "image/png" ? await finalDoc.embedPng(bytes) : await finalDoc.embedJpg(bytes);
    const maxWidth = A4_WIDTH - 2 * MARGIN;
    const maxHeight = A4_HEIGHT - 2 * MARGIN;
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
    const width = image.width * scale;
    const height = image.height * scale;

    const pdfPage = finalDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    pdfPage.drawImage(image, {
      x: (A4_WIDTH - width) / 2,
      y: (A4_HEIGHT - height) / 2,
      width,
      height,
    });
  }

  return Buffer.from(await finalDoc.save());
}
