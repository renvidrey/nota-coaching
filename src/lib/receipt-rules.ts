export interface ReceiptLine {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ReceiptTotals {
  subtotal: number;
  discount: number;
  vatRate: number;
  vatAmount: number;
  total: number;
}

/** Calcule le total encaissé : (lignes - remise) + TVA, arrondi à l'entier XAF. */
export function calculateReceiptTotals(
  lines: ReceiptLine[],
  discount = 0,
  vatRate = 0,
): ReceiptTotals {
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const taxableTotal = subtotal - discount;
  const vatAmount = Math.round((taxableTotal * vatRate) / 100);
  return { subtotal, discount, vatRate, vatAmount, total: taxableTotal + vatAmount };
}

export function validateReceiptInput(
  lines: ReceiptLine[],
  discount: number,
  vatRate: number,
): string | null {
  if (lines.length === 0) return "Ajoutez au moins une prestation au reçu.";
  if (lines.length > 8) return "Un reçu ne peut contenir plus de 8 lignes.";
  for (const line of lines) {
    if (!line.description.trim()) return "Renseignez la description de chaque prestation.";
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      return "Chaque quantité doit être un nombre entier supérieur à 0.";
    }
    if (!Number.isInteger(line.unitPrice) || line.unitPrice < 0) {
      return "Chaque prix unitaire doit être un nombre entier en XAF.";
    }
  }
  if (!Number.isInteger(discount) || discount < 0) {
    return "La remise doit être un montant entier positif ou nul.";
  }
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) {
    return "Le taux de TVA doit être compris entre 0 et 100 %.";
  }
  const totals = calculateReceiptTotals(lines, discount, vatRate);
  if (totals.subtotal - totals.discount <= 0 || totals.total <= 0) {
    return "La remise doit être inférieure au sous-total.";
  }
  return null;
}

/** Accepte les lignes JSON de la base et fournit un repli pour les anciens paiements. */
export function parseReceiptLines(
  value: unknown,
  fallbackDescription: string,
  fallbackAmount: number,
): ReceiptLine[] {
  if (Array.isArray(value)) {
    const parsed = value.flatMap((item): ReceiptLine[] => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const record = item as Record<string, unknown>;
      const description = String(record["description"] ?? "").trim();
      const quantity = Number(record["quantity"]);
      const unitPrice = Number(record["unit_price"] ?? record["unitPrice"]);
      if (
        !description ||
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        !Number.isInteger(unitPrice) ||
        unitPrice < 0
      ) {
        return [];
      }
      return [{ description, quantity, unitPrice }];
    });
    if (parsed.length > 0) return parsed;
  }
  return [
    {
      description: fallbackDescription,
      quantity: 1,
      unitPrice: Math.round(fallbackAmount),
    },
  ];
}
