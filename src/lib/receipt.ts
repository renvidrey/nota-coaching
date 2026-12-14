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

/* Charte Nota Coachings — couleurs fixes : le reçu est une image exportée. */
const C = {
  navy: "#0A2540",
  navySoft: "#143A63",
  emerald: "#007F5F",
  orange: "#FF6F3C",
  cream: "#FBF9F4",
  white: "#FFFFFF",
  slate: "#5A6472",
  line: "#E6E1D6",
  muted: "#9AA3AF",
  danger: "#C0392B",
  font: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
};

/** Dessine le reçu sur un canvas et renvoie un PNG. */
export async function renderReceipt(r: ReceiptData): Promise<Blob> {
  const W = 1080,
    H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  // La police est chargée par la page ; on l'attend pour éviter un rendu en police système.
  try {
    await document.fonts?.ready;
  } catch {
    /* le rendu continue avec la police de secours */
  }
  const logo = await loadLogo();

  // Fond crème de la charte.
  g.fillStyle = C.cream;
  g.fillRect(0, 0, W, H);

  // Bandeau navy + arches du logo en filigrane.
  g.fillStyle = C.navy;
  g.fillRect(0, 0, W, 300);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, 300);
  g.clip();
  g.strokeStyle = "rgba(255, 255, 255, 0.07)";
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(W - 110, 300, 190 + i * 92, Math.PI, 0);
    g.stroke();
  }
  g.restore();

  // Filet orange de la charte.
  g.fillStyle = C.orange;
  g.fillRect(0, 292, W, 8);

  // Logo officiel (blanc sur navy), sinon repli typographique.
  if (logo) {
    const logoH = 106;
    const logoW = (logo.width / logo.height) * logoH;
    g.drawImage(logo, 72, 62, logoW, logoH);
  } else {
    g.fillStyle = C.white;
    g.font = `800 64px ${C.font}`;
    g.fillText("NOTA", 72, 132);
    g.font = `600 20px ${C.font}`;
    g.fillText("COACHINGS", 74, 166);
  }

  g.textAlign = "right";
  g.fillStyle = "rgba(255, 255, 255, 0.55)";
  g.font = `600 22px ${C.font}`;
  g.fillText("REÇU DE PAIEMENT", W - 72, 122);
  g.fillStyle = C.white;
  g.font = `700 40px ${C.font}`;
  g.fillText(r.numero, W - 72, 180);

  g.textAlign = "left";
  const rows: [string, string][] = [
    ["Nom complet", r.nom],
    ["Objet", r.objet],
    ["Date", formatDate(r.date)],
    ["Mode", modeLabels[r.mode] ?? r.mode],
    ["Référence", r.reference || "—"],
  ];
  let y = 396;
  for (const [k, v] of rows) {
    g.fillStyle = C.slate;
    g.font = `600 22px ${C.font}`;
    g.fillText(k.toUpperCase(), 72, y);
    g.fillStyle = C.navy;
    g.font = `600 38px ${C.font}`;
    g.fillText(v.slice(0, 42), 72, y + 48);
    g.strokeStyle = C.line;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(72, y + 76);
    g.lineTo(W - 72, y + 76);
    g.stroke();
    y += 108;
  }

  // Bloc montant : émeraude de la charte, accent orange.
  const panelY = 1000;
  g.fillStyle = C.emerald;
  roundRect(g, 72, panelY, W - 144, 246, 32);
  g.fill();
  g.save();
  roundRect(g, 72, panelY, W - 144, 246, 32);
  g.clip();
  g.fillStyle = C.orange;
  g.fillRect(72, panelY, 8, 246);
  g.restore();

  g.fillStyle = "rgba(255, 255, 255, 0.72)";
  g.font = `500 26px ${C.font}`;
  g.fillText("Montant payé", 116, panelY + 66);
  g.fillStyle = C.white;
  g.font = `800 76px ${C.font}`;
  g.fillText(formatXAF(r.montant), 116, panelY + 158);

  if (r.reste !== null) {
    g.font = `600 28px ${C.font}`;
    if (r.reste === 0) {
      const label = "SOLDÉ";
      g.font = `700 24px ${C.font}`;
      const w = g.measureText(label).width + 44;
      g.fillStyle = "rgba(255, 255, 255, 0.94)";
      roundRect(g, W - 72 - 48 - w, panelY + 178, w, 46, 23);
      g.fill();
      g.fillStyle = C.emerald;
      g.textAlign = "center";
      g.fillText(label, W - 72 - 48 - w / 2, panelY + 209);
      g.textAlign = "left";
    } else {
      g.fillStyle = "rgba(255, 255, 255, 0.88)";
      g.fillText(`Reste dû : ${formatXAF(r.reste)}`, 116, panelY + 205);
    }
  }

  if (r.annule) {
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(-0.4);
    g.fillStyle = "rgba(192, 57, 43, 0.78)";
    g.font = `900 180px ${C.font}`;
    g.textAlign = "center";
    g.fillText("ANNULÉ", 0, 0);
    g.restore();
  }

  // Pied de page.
  g.strokeStyle = C.line;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(72, 1272);
  g.lineTo(W - 72, 1272);
  g.stroke();
  g.fillStyle = C.muted;
  g.font = `500 24px ${C.font}`;
  g.textAlign = "center";
  g.fillText("Merci pour votre confiance — Nota Coachings", W / 2, 1318);

  return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/png"));
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/brand/nota-logo-white.png";
  });
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export async function shareReceipt(blob: Blob, numero: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], `${numero}.png`, { type: "image/png" });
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
  a.download = `${numero}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
