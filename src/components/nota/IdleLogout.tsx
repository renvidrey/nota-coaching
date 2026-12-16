import { useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { idleStateAt } from "@/lib/idle-timer";

/**
 * Déconnecte l'utilisateur après 20 minutes sans activité.
 * Un compte à rebours de 60 secondes s'affiche avant la déconnexion ;
 * n'importe quel toucher, clic, frappe ou molette remet le compteur à zéro.
 */
export function IdleLogout() {
  const lastActivityRef = useRef(Date.now());
  const warningRef = useRef(false);
  const signingOutRef = useRef(false);
  const expiredRef = useRef(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    const onActivity = () => {
      if (!warningRef.current) lastActivityRef.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
    for (const event of events) window.addEventListener(event, onActivity, { passive: true });

    async function signOutForIdle() {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      try {
        toast.info("Session expirée après 20 minutes sans activité.");
        await supabase.auth.signOut();
      } finally {
        signingOutRef.current = false;
      }
    }

    const tick = window.setInterval(() => {
      if (signingOutRef.current) return;
      const state = idleStateAt(Date.now(), lastActivityRef.current);
      if (state.phase === "expired") {
        // On ne tente la déconnexion qu'une fois : si le réseau échoue, pas de rafale de toasts.
        if (!expiredRef.current) {
          expiredRef.current = true;
          void signOutForIdle();
        }
        return;
      }
      if (state.phase === "warning") {
        warningRef.current = true;
        setRemainingSeconds(Math.ceil(state.remainingMs / 1000));
        return;
      }
      warningRef.current = false;
      setRemainingSeconds((current) => (current === null ? current : null));
    }, 1000);

    return () => {
      for (const event of events) window.removeEventListener(event, onActivity);
      window.clearInterval(tick);
    };
  }, []);

  function stayConnected() {
    lastActivityRef.current = Date.now();
    warningRef.current = false;
    expiredRef.current = false;
    setRemainingSeconds(null);
  }

  function signOutNow() {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    void supabase.auth.signOut().finally(() => {
      signingOutRef.current = false;
    });
  }

  if (remainingSeconds === null) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-navy/60 p-4 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="idle-logout-title"
      aria-describedby="idle-logout-description"
    >
      <div className="w-full max-w-sm rounded-3xl border bg-card p-6 text-center shadow-xl">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-brand-orange-soft">
          <Timer className="size-6 text-brand-orange" aria-hidden />
        </div>
        <h2 id="idle-logout-title" className="mt-4 text-lg font-bold">
          Toujours là ?
        </h2>
        <p
          id="idle-logout-description"
          aria-live="polite"
          className="mt-2 text-sm text-muted-foreground"
        >
          Sans activité, vous serez déconnecté dans{" "}
          <b className="text-foreground">{remainingSeconds} s</b>.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button autoFocus className="h-11 w-full rounded-xl" onClick={stayConnected}>
            Rester connecté
          </Button>
          <Button variant="outline" className="h-11 w-full rounded-xl" onClick={signOutNow}>
            Se déconnecter
          </Button>
        </div>
      </div>
    </div>
  );
}
