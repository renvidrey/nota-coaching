import signatureAsset from "@/assets/signature-daphne.asset.json";
import { formatDate, formatXAF, modeLabels } from "./format";
import { calculateReceiptTotals, type ReceiptLine } from "./receipt-rules";

export interface ReceiptData {
  numero: string;
  nom: string;
  adresse: string | null;
  lignes: ReceiptLine[];
  montant: number;
  reste: number | null;
  date: string;
  mode: string;
  reference: string | null;
  remise: number;
  tvaTaux: number;
  /** Inscription obtenue au tarif promotionnel (colonne PROMO PERIOD du reçu). */
  periodePromotionnelle?: boolean;
  nomPromo?: string | null;
  annule?: boolean;
}

/* Reproduction du reçu officiel fourni par Nota Coachings. */
const C = {
  navy: "#102B49",
  headerBlue: "#123D73",
  emerald: "#008365",
  orange: "#FF6A00",
  white: "#FFFFFF",
  black: "#151515",
  slate: "#4F555D",
  line: "#373737",
  danger: "#C0392B",
  font: "'Plus Jakarta Sans', Arial, sans-serif",
};

function receiptAmount(value: number): string {
  return `XAF ${formatXAF(value).replace(/ XAF$/, "")}`;
}

/** Dessine le reçu officiel sur un canvas A4 et renvoie l'image JPEG de la page. */
export async function renderReceiptImage(r: ReceiptData): Promise<Blob> {
  const W = 1080;
  const H = 1528;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  try {
    await document.fonts?.ready;
  } catch {
    /* le rendu continue avec la police de secours */
  }
  const [logo, signature] = await Promise.all([
    loadImage("/brand/nota-logo-navy.png"),
    loadImage(signatureAsset.url),
  ]);
  const totals = calculateReceiptTotals(r.lignes, r.remise, r.tvaTaux);

  g.fillStyle = C.white;
  g.fillRect(0, 0, W, H);
  g.textBaseline = "alphabetic";

  if (logo) g.drawImage(logo, 60, 40, 230, 179);
  g.fillStyle = C.headerBlue;
  g.font = `800 50px ${C.font}`;
  g.fillText("PAYMENT RECEIPT", 392, 118);
  g.fillStyle = C.black;
  g.font = `700 21px ${C.font}`;
  g.fillText("LOGPOM-DOUALA CAMEROON", 505, 161);

  g.font = `700 19px ${C.font}`;
  g.fillText("RECEIPT NO.:", 64, 272);
  g.font = `500 19px ${C.font}`;
  g.fillText(r.numero, 232, 272);
  g.font = `700 19px ${C.font}`;
  g.fillText("DATE:", 706, 272);
  g.font = `500 19px ${C.font}`;
  g.fillText(formatDate(r.date), 776, 272);

  g.font = `700 19px ${C.font}`;
  g.fillText("BILLED TO:", 64, 315);
  if (r.adresse?.trim()) {
    g.fillText("ADDRESS:", 64, 355);
    g.font = `500 19px ${C.font}`;
    drawFittedText(g, r.adresse.trim(), 230, 355, 450, 19, 15, "left");
  }
  g.font = `700 20px ${C.font}`;
  drawFittedText(g, r.nom.toUpperCase(), 354, 318, 600, 20, 15, "center");

  const tableX = 60;
  const tableY = 440;
  const tableW = 960;
  const colWidths = [460, 180, 160, 160] as const;
  const headerH = 52;
  const rowH = 54;
  const rowCount = Math.max(5, r.lignes.length);
  const tableH = headerH + rowCount * rowH;
  const headers = ["PROMO PERIOD", "QTY.", "UNIT PRICE", "TOTAL"] as const;
  const headerColors = [C.white, C.headerBlue, C.orange, C.emerald] as const;

  let x = tableX;
  for (let i = 0; i < headers.length; i++) {
    const width = colWidths[i] ?? 0;
    g.fillStyle = headerColors[i] ?? C.white;
    g.fillRect(x, tableY, width, headerH);
    g.fillStyle = i === 2 ? C.black : i === 0 ? C.black : C.white;
    g.font = `500 17px ${C.font}`;
    g.textAlign = "center";
    g.fillText(headers[i] ?? "", x + width / 2, tableY + 34);
    x += width;
  }

  g.strokeStyle = C.line;
  g.lineWidth = 1.4;
  g.strokeRect(tableX, tableY, tableW, tableH);
  x = tableX;
  for (const width of colWidths.slice(0, -1)) {
    x += width;
    g.beginPath();
    g.moveTo(x, tableY);
    g.lineTo(x, tableY + tableH);
    g.stroke();
  }
  for (let row = 0; row <= rowCount; row++) {
    const y = tableY + headerH + row * rowH;
    g.beginPath();
    g.moveTo(tableX, y);
    g.lineTo(tableX + tableW, y);
    g.stroke();
  }

  const promoLabel = r.periodePromotionnelle
    ? r.nomPromo?.trim()
      ? `YES · ${r.nomPromo.trim().toUpperCase()}`
      : "YES"
    : "NO";

  r.lignes.forEach((line, index) => {
    const centerY = tableY + headerH + index * rowH + 35;
    const values = [
      promoLabel,
      String(line.quantity),
      receiptAmount(line.unitPrice),
      receiptAmount(line.quantity * line.unitPrice),
    ];
    let cellX = tableX;
    values.forEach((value, cellIndex) => {
      const width = colWidths[cellIndex] ?? 0;
      g.fillStyle = C.black;
      drawFittedText(g, value, cellX + width / 2, centerY, width - 24, 18, 12, "center");
      cellX += width;
    });
  });

  const detailsY = 1030;
  g.textAlign = "left";
  g.fillStyle = C.black;
  g.font = `700 18px ${C.font}`;
  g.fillText("PAYMENT METHOD:", 64, detailsY);
  g.font = `500 18px ${C.font}`;
  g.fillText(modeLabels[r.mode] ?? r.mode, 296, detailsY);

  let notesY = detailsY + 55;
  if (r.reference?.trim()) {
    g.font = `700 18px ${C.font}`;
    g.fillText("TRANSACTION ID:", 64, detailsY + 36);
    g.font = `500 18px ${C.font}`;
    g.fillText(r.reference.trim(), 296, detailsY + 36);
    notesY = detailsY + 91;
  }
  g.font = `700 18px ${C.font}`;
  g.fillText("NOTES: PAYMENT IS", 64, notesY);
  g.fillText("NON-REFUNDABLE", 64, notesY + 26);

  const totalX = 706;
  const totalW = 310;
  g.font = `500 18px ${C.font}`;
  let rowY = detailsY + 3;
  let lastRowY = rowY;
  g.textAlign = "left";
  g.fillText("SUB-TOTAL:", totalX, rowY);
  g.textAlign = "right";
  g.fillText(receiptAmount(totals.subtotal), totalX + totalW, rowY);
  totalRule(g, totalX, rowY - 17, totalW);

  if (totals.discount > 0) {
    rowY += 37;
    lastRowY = rowY;
    g.textAlign = "left";
    g.fillText("DISCOUNT:", totalX, rowY);
    g.textAlign = "right";
    g.fillText(receiptAmount(totals.discount), totalX + totalW, rowY);
    totalRule(g, totalX, rowY - 17, totalW);
  }
  if (totals.vatRate > 0) {
    rowY += 37;
    lastRowY = rowY;
    g.textAlign = "left";
    g.fillText(`VAT (${formatRate(totals.vatRate)}%):`, totalX, rowY);
    g.textAlign = "right";
    g.fillText(receiptAmount(totals.vatAmount), totalX + totalW, rowY);
    totalRule(g, totalX, rowY - 17, totalW);
  }

  const totalY = lastRowY + 43;
  g.textAlign = "left";
  g.font = `500 29px ${C.font}`;
  g.fillText("TOTAL:", totalX, totalY);
  g.textAlign = "right";
  g.fillText(receiptAmount(totals.total), totalX + totalW, totalY);
  totalRule(g, totalX, totalY - 24, totalW);

  if (r.reste !== null) {
    g.textAlign = "left";
    g.fillStyle = r.reste > 0 ? C.orange : C.emerald;
    g.font = `700 17px ${C.font}`;
    g.fillText("BALANCE DUE:", totalX, totalY + 43);
    g.textAlign = "right";
    g.fillText(receiptAmount(r.reste), totalX + totalW, totalY + 43);
  }

  g.textAlign = "center";
  g.fillStyle = C.black;
  g.font = `500 16px ${C.font}`;
  g.fillText("SIGNATURE", 861, 1252);
  if (signature) {
    const signatureH = 128;
    const signatureW = (signature.width / signature.height) * signatureH;
    g.drawImage(signature, 861 - signatureW / 2, 1264, signatureW, signatureH);
  } else {
    g.font = `italic 700 34px ${C.font}`;
    g.fillText("Daphne Sirri", 861, 1335);
  }
  g.fillStyle = C.black;
  g.font = `700 19px ${C.font}`;
  g.fillText("DAPHNE SIRRI", 861, 1411);
  g.font = `500 16px ${C.font}`;
  g.fillText("MANAGER", 861, 1438);

  g.textAlign = "left";
  g.fillStyle = C.slate;
  g.font = `italic 500 16px ${C.font}`;
  g.fillText("Nota Coaching Registration: P078512691434H", 54, 1365);
  g.fillText("For appointments or inquiries, reach out to us at:", 54, 1392);
  g.fillText("Contact Number: 00237 650 96 66 22", 54, 1419);
  g.fillText("Email Address: info@notacoachings.com", 54, 1446);

  if (r.annule) {
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(-0.35);
    g.fillStyle = "rgba(192, 57, 43, 0.72)";
    g.font = `900 150px ${C.font}`;
    g.textAlign = "center";
    g.fillText("ANNULÉ", 0, 0);
    g.restore();
  }

  return await new Promise<Blob>((resolve, reject) => {
    c.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Impossible de préparer le contenu du reçu."));
      },
      "image/jpeg",
      0.95,
    );
  });
}

/** Empaquette l'image du reçu dans un PDF A4 d'une page. */
export async function renderReceipt(r: ReceiptData): Promise<Blob> {
  const imageBlob = await renderReceiptImage(r);

  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Reçu ${r.numero} — Nota Coachings`);
  pdf.setAuthor("Nota Coachings");
  pdf.setSubject(`Reçu de paiement ${r.numero}`);
  pdf.setCreator("Nota Coachings");
  const image = await pdf.embedJpg(await imageBlob.arrayBuffer());
  const page = pdf.addPage([595.28, 841.92]);
  page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.92 });
  const bytes = await pdf.save();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return new Blob([buffer], { type: "application/pdf" });
}

function drawFittedText(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  startSize: number,
  minSize: number,
  align: CanvasTextAlign,
) {
  let size = startSize;
  g.textAlign = align;
  do {
    g.font = `500 ${size}px ${C.font}`;
    if (g.measureText(text).width <= maxWidth) break;
    size -= 1;
  } while (size > minSize);
  g.fillText(text, x, y, maxWidth);
}

function totalRule(g: CanvasRenderingContext2D, x: number, y: number, width: number) {
  g.strokeStyle = C.slate;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + width, y);
  g.stroke();
}

function formatRate(rate: number): string {
  return Number(rate.toFixed(2)).toString();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function shareReceipt(blob: Blob, numero: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], `${numero}.pdf`, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `Reçu ${numero}`,
        text: `Reçu ${numero} — Nota Coachings`,
      });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${numero}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}
