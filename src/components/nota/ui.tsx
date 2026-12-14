import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {action}
        <button
          aria-label="Déconnexion"
          onClick={() => supabase.auth.signOut()}
          className="rounded-full p-2 text-muted-foreground md:hidden"
        >
          <LogOut className="size-5" />
        </button>
      </div>
    </header>
  );
}

export function StatCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  tone?: "default" | "primary" | "success" | "warning";
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border p-4",
        tone === "primary" && "border-transparent bg-primary text-primary-foreground",
        tone === "success" && "border-brand-emerald/20 bg-brand-emerald-soft",
        tone === "warning" && "border-brand-orange/25 bg-brand-orange-soft",
        tone === "default" && "border-border bg-card",
      )}
    >
      {tone === "primary" && (
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-brand-orange/80" />
      )}
      <div
        className={cn(
          "text-xs font-medium",
          tone === "primary" && "text-primary-foreground/70",
          tone === "success" && "text-brand-emerald",
          tone === "warning" && "text-warning-foreground",
          tone === "default" && "text-muted-foreground",
        )}
      >
        {label}
      </div>
      <div className="mt-1 text-xl font-bold tracking-tight md:text-2xl">{value}</div>
    </div>
  );
}

const tones: Record<string, string> = {
  soldee: "bg-brand-emerald-soft text-brand-emerald",
  reservee: "bg-brand-orange-soft text-warning-foreground",
  expiree: "bg-destructive/10 text-destructive",
  actif: "bg-brand-emerald-soft text-brand-emerald",
  a_renouveler: "bg-brand-orange-soft text-warning-foreground",
  en_grace: "bg-destructive/10 text-destructive",
  a_retirer: "bg-destructive text-destructive-foreground",
  valide: "bg-brand-emerald-soft text-brand-emerald",
  annule: "bg-destructive/10 text-destructive",
};

export function Pill({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tones[kind] ?? "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
