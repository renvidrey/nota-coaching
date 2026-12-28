import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";
import { renderReceipt, shareReceipt, type ReceiptData } from "./receipt";
import { parseReceiptLines } from "./receipt-rules";

type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];

export function receiptDataFromPayment(
  payment: PaymentRow,
  details: {
    nom: string;
    objet: string;
    reste: number | null;
    annule?: boolean;
    periodePromotionnelle?: boolean;
    nomPromo?: string | null;
  },
): ReceiptData {
  return {
    numero: payment.numero_recu ?? "NC-RECU",
    nom: details.nom,
    adresse: payment.adresse_facturation,
    lignes: parseReceiptLines(payment.lignes_recu, details.objet, payment.montant),
    montant: payment.montant,
    reste: details.reste,
    date: payment.date_paiement,
    mode: payment.mode,
    reference: payment.reference_transaction,
    remise: payment.remise,
    tvaTaux: Number(payment.tva_taux),
    periodePromotionnelle: details.periodePromotionnelle ?? false,
    nomPromo: details.nomPromo ?? null,
    ...(details.annule === undefined ? {} : { annule: details.annule }),
  };
}

export function formatPaymentError(message: string): string {
  if (/REFERENCE_DEJA_UTILISEE|payments_ref_unique_valid|duplicate key/i.test(message)) {
    return "Cette référence de transaction a déjà été utilisée pour un autre paiement valide.";
  }
  if (/supprim/i.test(message)) {
    return "Suppression impossible : un paiement ne peut être qu'annulé avec un motif.";
  }
  if (/motif d'annulation/i.test(message)) {
    return "Le motif d'annulation est obligatoire.";
  }
  if (/Seul le boss/i.test(message)) {
    return "Seul le boss peut modifier le statut de vérification.";
  }
  if (/modifié/i.test(message)) {
    return "Un paiement enregistré ne peut pas être modifié.";
  }
  return message;
}

export async function generateAndShareReceipt(data: ReceiptData): Promise<void> {
  try {
    const blob = await renderReceipt(data);
    const result = await shareReceipt(blob, data.numero);
    toast.success(
      result === "shared"
        ? `Reçu ${data.numero} prêt à partager`
        : `Reçu ${data.numero} téléchargé (PDF)`,
    );
  } catch (err) {
    console.error(err);
    toast.error("Impossible de générer le PDF du reçu.");
  }
}
