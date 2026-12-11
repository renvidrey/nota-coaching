import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Field } from "@/components/nota/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatXAF } from "@/lib/format";
import { formatPaymentError } from "@/lib/payments";

export interface CancelPaymentTarget {
  id: string;
  numero_recu: string | null;
  montant: number;
  nom?: string | undefined;
}

export function CancelPaymentDialog({
  target,
  onClose,
  onCancelled,
}: {
  target: CancelPaymentTarget | null;
  onClose: () => void;
  onCancelled?: (() => void) | undefined;
}) {
  const qc = useQueryClient();
  const [motif, setMotif] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) setMotif("");
  }, [target]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    const clean = motif.trim();
    if (!clean) {
      toast.error("Le motif d'annulation est obligatoire.");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("payments")
      .update({ statut: "annule", motif_annulation: clean })
      .eq("id", target.id);
    setSaving(false);
    if (error) {
      toast.error(formatPaymentError(error.message));
      return;
    }
    toast.success(`Paiement ${target.numero_recu ?? ""} annulé`);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["payments"] }),
      qc.invalidateQueries({ queryKey: ["promo_stats"] }),
      qc.invalidateQueries({ queryKey: ["student_detail"] }),
      qc.invalidateQueries({ queryKey: ["memberships"] }),
    ]);
    onCancelled?.();
    onClose();
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Ban className="size-5" /> Annuler le paiement
          </DialogTitle>
        </DialogHeader>
        {target && (
          <form onSubmit={submit} className="space-y-4">
            <div className="rounded-xl bg-muted/60 p-3 text-sm">
              <div className="font-semibold">
                {target.numero_recu ?? "Paiement"} — {formatXAF(target.montant)}
              </div>
              {target.nom && <div className="text-xs text-muted-foreground">{target.nom}</div>}
              <p className="mt-1 text-xs text-muted-foreground">
                Aucun paiement ne peut être supprimé. La ligne restera visible comme annulée et les
                soldes seront recalculés automatiquement.
              </p>
            </div>
            <Field label="Motif d'annulation (obligatoire)">
              <Textarea
                required
                rows={3}
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder="Ex : Erreur de saisie sur le montant, doublon de référence..."
              />
            </Field>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-11 flex-1" onClick={onClose}>
                Retour
              </Button>
              <Button type="submit" variant="destructive" className="h-11 flex-1" disabled={saving}>
                {saving ? "Annulation…" : "Confirmer l'annulation"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
