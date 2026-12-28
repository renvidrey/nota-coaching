import { describe, expect, it } from "vitest";
import { receiptDataFromPayment } from "@/lib/payments";
import type { Database } from "@/integrations/supabase/types";

type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];

const payment = {
  id: "00000000-0000-0000-0000-000000000001",
  numero_recu: "NC-2027-0001",
  montant: 150_000,
  adresse_facturation: "Cameroun, Douala",
  lignes_recu: [{ description: "PROMO JANVIER 2027", quantity: 1, unit_price: 150_000 }],
  date_paiement: "2026-12-28",
  mode: "orange_money",
  reference_transaction: null,
  remise: 0,
  tva_taux: 0,
  statut: "valide",
  verifie: false,
  kind: "enrollment",
  enrollment_id: "00000000-0000-0000-0000-000000000002",
  membership_id: null,
  preuve_path: "student/proof.jpg",
  motif_annulation: null,
  verifie_par: null,
  verifie_le: null,
  created_by: null,
  created_at: "2026-12-28T10:00:00Z",
} as unknown as PaymentRow;

describe("Conversion paiement → reçu", () => {
  it("transmet la période promotionnelle et le nom de la promo", () => {
    const receipt = receiptDataFromPayment(payment, {
      nom: "Awa Ngo Bassong",
      objet: "Promo Janvier 2027",
      reste: 25_000,
      periodePromotionnelle: true,
      nomPromo: "Promo Janvier 2027",
    });

    expect(receipt.periodePromotionnelle).toBe(true);
    expect(receipt.nomPromo).toBe("Promo Janvier 2027");
    expect(receipt.adresse).toBe("Cameroun, Douala");
    expect(receipt.reference).toBeNull();
    expect(receipt.tvaTaux).toBe(0);
    expect(receipt.lignes).toEqual([
      { description: "PROMO JANVIER 2027", quantity: 1, unitPrice: 150_000 },
    ]);
  });

  it("met la période promotionnelle à Non par défaut", () => {
    const receipt = receiptDataFromPayment(payment, {
      nom: "Awa Ngo Bassong",
      objet: "Inscription programme",
      reste: null,
    });

    expect(receipt.periodePromotionnelle).toBe(false);
    expect(receipt.nomPromo).toBeNull();
  });
});
