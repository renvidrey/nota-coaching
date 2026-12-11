import { ensureDevAccount } from "@/lib/dev-account.functions";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail } from "lucide-react";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connexion — Nota Coachings" },
      { name: "description", content: "Connectez-vous à Nota Coachings avec votre email." },
      { property: "og:title", content: "Connexion — Nota Coachings" },
      { property: "og:description", content: "Connectez-vous à Nota Coachings avec votre email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/" });
  },
  component: AuthPage,
});

function AuthPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) navigate({ to: "/" });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setState("sending");
    if (email.trim().toLowerCase() === "ekoulepaulpatrice@gmail.com") {
      await ensureDevAccount({ data: { email } });
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    });
    if (error) {
      setState("idle");
      setError(
        /signups not allowed|not found|otp_disabled/i.test(error.message)
          ? "Cet email n'a pas d'accès. Demandez à l'équipe Nota de vous créer un compte."
          : "Envoi impossible pour le moment. Réessayez dans une minute.",
      );
      return;
    }
    setState("sent");
  }

  return (
    <main className="flex min-h-screen flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-10">
          <div className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-primary text-2xl font-extrabold text-primary-foreground">N</div>
          <h1 className="text-3xl font-bold tracking-tight">Nota Coachings</h1>
          <p className="mt-2 text-muted-foreground">Recevez un lien de connexion par email. Aucun mot de passe.</p>
        </div>
        {state === "sent" ? (
          <div className="rounded-2xl border bg-card p-6">
            <Mail className="mb-3 size-8 text-primary" />
            <p className="font-semibold">Vérifiez votre boîte mail</p>
            <p className="mt-1 text-sm text-muted-foreground">Un lien de connexion a été envoyé à {email}. Ouvrez-le sur cet appareil.</p>
            <Button variant="ghost" className="mt-4 h-11 w-full" onClick={() => setState("idle")}>Utiliser un autre email</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required autoComplete="email" inputMode="email" className="h-12 text-base"
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.com" />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="h-12 w-full text-base" disabled={state === "sending"}>
              {state === "sending" ? "Envoi…" : "Recevoir mon lien"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
