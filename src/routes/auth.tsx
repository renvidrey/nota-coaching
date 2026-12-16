import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/nota/Brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, CheckCircle2, Mail, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connexion — Nota Coachings" },
      { name: "description", content: "Connectez-vous à Nota Coachings." },
      { property: "og:title", content: "Connexion — Nota Coachings" },
      { property: "og:description", content: "Connectez-vous à Nota Coachings." },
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

const features = [
  "Ventes, paiements et soldes toujours à jour.",
  "Reçus générés puis partagés sur WhatsApp en un geste.",
  "Chaque élève ne voit que son propre espace.",
];

function AuthPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "link" | "reset">("password");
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
    const mail = email.trim().toLowerCase();
    if (mode === "password") {
      const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
      setState("idle");
      if (error) {
        setError(
          /invalid/i.test(error.message)
            ? "Email ou mot de passe incorrect. Première connexion ? Créez votre mot de passe ci-dessous."
            : "Connexion impossible pour le moment. Réessayez dans une minute.",
        );
      }
      return;
    }
    const { error } =
      mode === "reset"
        ? await supabase.auth.resetPasswordForEmail(mail, {
            redirectTo: `${window.location.origin}/reset-password`,
          })
        : await supabase.auth.signInWithOtp({
            email: mail,
            options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
          });
    if (error) {
      // On ne révèle pas si un email possède un compte : même écran de confirmation.
      if (/signups not allowed|not found|otp_disabled/i.test(error.message)) {
        setState("sent");
        return;
      }
      setState("idle");
      setError("Envoi impossible pour le moment. Réessayez dans une minute.");
      return;
    }
    setState("sent");
  }

  return (
    <main className="relative grid min-h-screen bg-background lg:grid-cols-[1.05fr_1fr]">
      <div aria-hidden className="brand-rule absolute inset-x-0 top-0 z-20 h-1 lg:hidden" />

      {/* Panneau de marque (bureau) */}
      <section className="brand-panel relative hidden min-h-screen flex-col overflow-hidden p-12 text-white lg:flex xl:p-14">
        <BrandLogo tone="white" eager className="relative z-10 w-40" />

        <div className="relative z-10 my-auto max-w-md py-14">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/50">
            Espace de gestion
          </p>
          <h2 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight xl:text-[2.85rem]">
            Vos ventes, vos paiements, <span className="text-brand-orange">vos reçus</span> — au
            même endroit.
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-white/65">
            Fini les tableurs et les captures WhatsApp. Nota Coachings réunit les inscriptions, les
            soldes et les reçus de l'école dans un seul espace.
          </p>
          <ul className="mt-9 space-y-3.5">
            {features.map((feature) => (
              <li key={feature} className="flex items-start gap-3 text-sm text-white/80">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-orange" aria-hidden />
                {feature}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-[11px] text-white/40">
          © {new Date().getFullYear()} Nota Coachings
        </p>

        {/* Arches du logo, en filigrane */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-52 opacity-60"
        >
          <div className="brand-arch absolute bottom-0 left-1/2 h-[22rem] w-[44rem] -translate-x-1/2" />
          <div className="brand-arch absolute bottom-0 left-1/2 h-[15rem] w-[30rem] -translate-x-1/2" />
          <div className="brand-arch absolute bottom-0 left-1/2 h-[8rem] w-[16rem] -translate-x-1/2" />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute -left-28 top-24 size-64 rounded-full bg-brand-orange/10 blur-3xl"
        />
      </section>

      {/* Formulaire */}
      <section className="relative flex min-h-screen flex-col justify-start px-6 pb-14 pt-10 sm:px-10 lg:justify-center lg:py-14">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-9 lg:hidden">
            <BrandLogo tone="navy" eager className="w-36" />
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-emerald">
            Accès sécurisé
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Connexion</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {mode === "password"
              ? "Connectez-vous avec votre email et votre mot de passe."
              : mode === "reset"
                ? "Première connexion ou mot de passe oublié : recevez un lien pour choisir votre mot de passe."
                : "Recevez un lien de connexion par email, sans mot de passe."}
          </p>

          <div className="mt-8">
            {state === "sent" ? (
              <div className="rounded-3xl border border-brand-emerald/20 bg-card p-6 shadow-sm">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-brand-emerald-soft">
                  <Mail className="size-5 text-brand-emerald" aria-hidden />
                </div>
                <p className="mt-4 font-semibold">Vérifiez votre boîte mail</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Si un compte existe pour <b className="text-foreground">{email}</b>,{" "}
                  {mode === "reset"
                    ? "un lien pour choisir votre mot de passe vient d'être envoyé."
                    : "un lien de connexion vient d'être envoyé."}{" "}
                  Ouvrez-le sur cet appareil. Pensez à vérifier les spams.
                </p>
                <Button
                  variant="outline"
                  className="mt-5 h-11 w-full rounded-xl"
                  onClick={() => setState("idle")}
                >
                  Utiliser un autre email
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    inputMode="email"
                    className="h-12 rounded-xl bg-card px-4 text-base shadow-sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                  />
                </div>
                {mode === "password" && (
                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe</Label>
                    <Input
                      id="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      className="h-12 rounded-xl bg-card px-4 text-base shadow-sm"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                )}
                {error && (
                  <p className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  variant="brand"
                  className="h-12 w-full rounded-xl text-base"
                  disabled={state === "sending"}
                >
                  {state === "sending" ? (
                    mode === "password" ? (
                      "Connexion…"
                    ) : (
                      "Envoi…"
                    )
                  ) : (
                    <>
                      {mode === "password"
                        ? "Se connecter"
                        : mode === "reset"
                          ? "Recevoir le lien"
                          : "Recevoir mon lien"}
                      <ArrowRight className="size-4" aria-hidden />
                    </>
                  )}
                </Button>
                <div className="flex flex-col gap-2 pt-1 text-sm">
                  {mode !== "reset" && (
                    <button
                      type="button"
                      className="text-left font-medium text-brand-emerald hover:underline"
                      onClick={() => {
                        setMode("reset");
                        setError(null);
                      }}
                    >
                      Première connexion ou mot de passe oublié ?
                    </button>
                  )}
                  {mode !== "link" && (
                    <button
                      type="button"
                      className="text-left text-muted-foreground hover:underline"
                      onClick={() => {
                        setMode("link");
                        setError(null);
                      }}
                    >
                      Se connecter par lien email
                    </button>
                  )}
                  {mode !== "password" && (
                    <button
                      type="button"
                      className="text-left text-muted-foreground hover:underline"
                      onClick={() => {
                        setMode("password");
                        setError(null);
                      }}
                    >
                      Se connecter avec un mot de passe
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <p className="mt-8 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand-emerald" aria-hidden />
            Accès réservé à l'équipe et aux élèves inscrits chez Nota Coachings.
          </p>
        </div>
      </section>
    </main>
  );
}
