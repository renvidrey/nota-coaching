import { useEffect, useState } from "react";
import { ExternalLink, FileImage } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ProofPreviewDialogProps {
  preuvePath: string | null;
  title?: string;
  onClose: () => void;
}

export function ProofPreviewDialog({
  preuvePath,
  title = "Preuve de paiement",
  onClose,
}: ProofPreviewDialogProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preuvePath) {
      setUrl(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    supabase.storage
      .from("preuves")
      .createSignedUrl(preuvePath, 300)
      .then(({ data, error: err }) => {
        if (cancelled) return;
        setLoading(false);
        if (err || !data?.signedUrl) {
          setError("Impossible de charger le justificatif privé.");
          return;
        }
        setUrl(data.signedUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [preuvePath]);

  return (
    <Dialog open={!!preuvePath} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileImage className="size-5 text-primary" />
            {title}
          </DialogTitle>
        </DialogHeader>
        {loading && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Chargement du lien temporaire…
          </p>
        )}
        {error && <p className="py-6 text-center text-sm text-destructive">{error}</p>}
        {url && !loading && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border bg-muted/40">
              <img src={url} alt={title} className="max-h-[60vh] w-full object-contain" />
            </div>
            <Button asChild variant="outline" className="h-11 w-full">
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" /> Ouvrir en grand (lien valide 5 min)
              </a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
