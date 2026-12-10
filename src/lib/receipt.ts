import { formatDate, formatXAF, modeLabels } from "./format";

export interface ReceiptData {
  numero: string;
  nom: string;
  objet: string;
  montant: number;
  reste: number | null;
  date: string;
  mode: string;
  reference: string | null;
  annule?: boolean;
}

/** Dessine le reçu sur un canvas et renvoie un PNG. Couleurs fixes : c'est une image exportée. */
export async function renderReceipt(r: ReceiptData): Promise<Blob> {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#FBF9F4"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#1F8A6B"; g.fillRect(0, 0, W, 260);
  g.fillStyle = "#FFFFFF";
  g.font = "700 64px 'Plus Jakarta Sans', sans-serif"; g.fillText("Nota Coachings", 80, 130);
  g.font = "500 34px 'Plus Jakarta Sans', sans-serif"; g.fillText("Reçu de paiement", 80, 195);
  g.textAlign = "right"; g.font = "700 38px 'Plus Jakarta Sans', sans-serif"; g.fillText(r.numero, W - 80, 195);
  g.textAlign = "left";
  const rows: [string, string][] = [
    ["Nom complet", r.nom],
    ["Objet", r.objet],
    ["Date", formatDate(r.date)],
    ["Mode", modeLabels[r.mode] ?? r.mode],
    ["Référence", r.reference || "—"],
  ];
  let y = 360;
  for (const [k, v] of rows) {
    g.fillStyle = "#6B7280"; g.font = "500 30px 'Plus Jakarta Sans', sans-serif"; g.fillText(k, 80, y);
    g.fillStyle = "#1E2433"; g.font = "600 40px 'Plus Jakarta Sans', sans-serif"; g.fillText(v.slice(0, 40), 80, y + 52);
    y += 130;
  }
  g.fillStyle = "#E8F3EE"; roundRect(g, 60, y, W - 120, 260, 32); g.fill();
  g.fillStyle = "#1F5F4C"; g.font = "500 32px 'Plus Jakarta Sans', sans-serif"; g.fillText("Montant payé", 110, y + 70);
  g.font = "800 80px 'Plus Jakarta Sans', sans-serif"; g.fillText(formatXAF(r.montant), 110, y + 160);
  if (r.reste !== null) {
    g.font = "600 34px 'Plus Jakarta Sans', sans-serif";
    g.fillText(r.reste === 0 ? "Soldé ✓" : `Reste dû : ${formatXAF(r.reste)}`, 110, y + 225);
  }
  if (r.annule) {
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.4);
    g.fillStyle = "rgba(200,40,40,0.75)"; g.font = "900 180px sans-serif"; g.textAlign = "center"; g.fillText("ANNULÉ", 0, 0);
    g.restore();
  }
  g.fillStyle = "#9CA3AF"; g.font = "400 26px 'Plus Jakarta Sans', sans-serif"; g.textAlign = "center";
  g.fillText("Merci pour votre confiance — Nota Coachings", W / 2, H - 60);
  return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/png"));
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export async function shareReceipt(blob: Blob, numero: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], `${numero}.png`, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: `Reçu ${numero}`, text: `Reçu ${numero} — Nota Coachings` });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `${numero}.png`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
