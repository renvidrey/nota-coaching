import { describe, expect, it } from "vitest";
import {
  calculateReceiptTotals,
  parseReceiptLines,
  validateReceiptInput,
  type ReceiptLine,
} from "@/lib/receipt-rules";

const modelLines: ReceiptLine[] = [
  { description: "PRE-REGISTRATION", quantity: 1, unitPrice: 10_000 },
  { description: "90 DAYS TRAINING", quantity: 1, unitPrice: 90_000 },
  { description: "REGISTRATION FEES", quantity: 1, unitPrice: 50_000 },
];

describe("Calculs du reçu Nota Coachings", () => {
  it("reproduit le total de 150 000 XAF du reçu fourni", () => {
    expect(calculateReceiptTotals(modelLines)).toEqual({
      subtotal: 150_000,
      discount: 0,
      vatRate: 0,
      vatAmount: 0,
      total: 150_000,
    });
  });

  it("retranche la remise avant de calculer le total", () => {
    expect(calculateReceiptTotals(modelLines, 10_000).total).toBe(140_000);
  });

  it("applique la TVA facultative de 19,25 % après la remise", () => {
    expect(calculateReceiptTotals(modelLines, 0, 19.25)).toMatchObject({
      vatAmount: 28_875,
      total: 178_875,
    });
    expect(calculateReceiptTotals(modelLines, 10_000, 19.25)).toMatchObject({
      vatAmount: 26_950,
      total: 166_950,
    });
  });

  it("multiplie chaque prix unitaire par sa quantité", () => {
    const totals = calculateReceiptTotals([
      { description: "Cours", quantity: 3, unitPrice: 12_500 },
    ]);
    expect(totals.subtotal).toBe(37_500);
    expect(totals.total).toBe(37_500);
  });
});

describe("Validation du formulaire de reçu", () => {
  it("refuse une remise qui annule ou dépasse le sous-total", () => {
    expect(validateReceiptInput(modelLines, 150_000, 0)).toBe(
      "La remise doit être inférieure au sous-total.",
    );
    expect(validateReceiptInput(modelLines, 150_001, 0)).toBe(
      "La remise doit être inférieure au sous-total.",
    );
  });

  it("exige des quantités et des prix entiers", () => {
    expect(
      validateReceiptInput([{ description: "Cours", quantity: 1.5, unitPrice: 10_000 }], 0, 0),
    ).toBe("Chaque quantité doit être un nombre entier supérieur à 0.");
    expect(
      validateReceiptInput([{ description: "Cours", quantity: 1, unitPrice: 10_000.5 }], 0, 0),
    ).toBe("Chaque prix unitaire doit être un nombre entier en XAF.");
  });

  it("limite la TVA entre 0 et 100 % et le reçu à 8 lignes", () => {
    expect(validateReceiptInput(modelLines, 0, 19.26)).toBeNull();
    expect(validateReceiptInput(modelLines, 0, 101)).toBe(
      "Le taux de TVA doit être compris entre 0 et 100 %.",
    );
    const nineLines = Array.from({ length: 9 }, (_, index) => ({
      description: `Prestation ${index + 1}`,
      quantity: 1,
      unitPrice: 1_000,
    }));
    expect(validateReceiptInput(nineLines, 0, 0)).toBe(
      "Un reçu ne peut contenir plus de 8 lignes.",
    );
  });
});

describe("Lecture des anciens et nouveaux paiements", () => {
  it("lit les lignes enregistrées par le formulaire", () => {
    expect(
      parseReceiptLines(
        [{ description: "FORMATION", quantity: 2, unit_price: 25_000 }],
        "Ancien objet",
        10_000,
      ),
    ).toEqual([{ description: "FORMATION", quantity: 2, unitPrice: 25_000 }]);
  });

  it("reconstruit une ligne pour un ancien paiement sans détail", () => {
    expect(parseReceiptLines([], "Cohorte janvier 2027", 200_000)).toEqual([
      { description: "Cohorte janvier 2027", quantity: 1, unitPrice: 200_000 },
    ]);
  });
});
