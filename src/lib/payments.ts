import { toast } from "sonner";
import { renderReceipt, shareReceipt, type ReceiptData } from "./receipt";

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
        : `Reçu ${data.numero} téléchargé (PNG)`,
    );
  } catch (err) {
    console.error(err);
    toast.error("Impossible de générer l'image du reçu.");
  }
}
