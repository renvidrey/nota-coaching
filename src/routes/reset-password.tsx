import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/nota/Brand";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password-policy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({ meta: [{ title: "Choisir mon mot de passe — Nota Coachings" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => data.session && setReady(true));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const policyError = validatePassword(pwd);
    if (policyError) return setError(policyError);
    if (pwd !== pwd2) return setError("Les deux mots de passe ne correspondent pas.");
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: pwd });
    setSaving(false);
    if (error) {
      setError(
        /weak|pwned|leaked/i.test(error.message)
          ? "Mot de passe trop faible, choisissez-en un autre."
          : "Enregistrement impossible. Redemandez un lien.",
      );
      return;
    }
    navigate({ to: "/" });
  }

  return (
    <main className="flex min-h-screen items-start justify-center bg-background px-6 pt-14">
      <div className="w-full max-w-sm">
        <BrandLogo tone="navy" eager className="mb-9 w-36" />
        <h1 className="text-3xl font-bold tracking-tight">Choisir mon mot de passe</h1>
        {!ready ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Ouvrez cette page depuis le lien reçu par email. Si le lien a expiré, redemandez-en un
            depuis la page de connexion.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="pwd">Nouveau mot de passe</Label>
              <Input
                id="pwd"
                type="password"
                autoComplete="new-password"
                required
                minLength={PASSWORD_MIN_LENGTH}
                className="h-12 rounded-xl"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {PASSWORD_MIN_LENGTH} caractères minimum, avec au moins une lettre et un chiffre.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pwd2">Confirmer</Label>
              <Input
                id="pwd2"
                type="password"
                autoComplete="new-password"
                required
                className="h-12 rounded-xl"
                value={pwd2}
                onChange={(e) => setPwd2(e.target.value)}
              />
            </div>
            {error && (
              <p className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              variant="brand"
              className="h-12 w-full rounded-xl text-base"
              disabled={saving}
            >
              {saving ? "Enregistrement…" : "Enregistrer et me connecter"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
