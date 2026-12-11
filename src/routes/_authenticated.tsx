import { createFileRoute, Link, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  Wallet,
  CalendarClock,
  LogOut,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadSession, can, type AppRole } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const session = await loadSession();
    if (!session) throw redirect({ to: "/auth" });
    return { session };
  },
  component: Layout,
});

type NavItem = {
  to:
    | "/tableau"
    | "/promos"
    | "/etudiants"
    | "/paiements"
    | "/abonnements"
    | "/mon-espace"
    | "/equipe";
  label: string;
  icon: typeof Users;
};

function navFor(roles: AppRole[]): NavItem[] {
  if (!can.staff(roles)) return [{ to: "/mon-espace", label: "Mon espace", icon: UserRound }];
  const items: NavItem[] = [];
  if (can.finance(roles)) items.push({ to: "/tableau", label: "Accueil", icon: LayoutDashboard });
  items.push({ to: "/promos", label: "Promos", icon: GraduationCap });
  items.push({ to: "/etudiants", label: "Étudiants", icon: Users });
  if (can.finance(roles)) items.push({ to: "/paiements", label: "Paiements", icon: Wallet });
  if (can.finance(roles))
    items.push({ to: "/abonnements", label: "Relances", icon: CalendarClock });
  if (can.boss(roles)) items.push({ to: "/equipe", label: "Équipe", icon: ShieldCheck });
  return items;
}

function Layout() {
  const { session } = Route.useRouteContext();
  const router = useRouter();
  const items = navFor(session.roles);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((e) => {
      if (e === "SIGNED_OUT") router.navigate({ to: "/auth" });
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  return (
    <div className="min-h-screen pb-24 md:pb-0 md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r bg-sidebar p-4 md:flex">
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary font-extrabold text-primary-foreground">
            N
          </div>
          <span className="font-bold">Nota Coachings</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent"
              activeProps={{ className: "bg-accent text-accent-foreground" }}
            >
              <i.icon className="size-5" /> {i.label}
            </Link>
          ))}
        </nav>
        <div className="truncate px-3 pb-2 text-xs text-muted-foreground">{session.email}</div>
        <button
          onClick={() => supabase.auth.signOut()}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent"
        >
          <LogOut className="size-5" /> Déconnexion
        </button>
      </aside>
      <main className="mx-auto max-w-3xl px-4 pt-6 md:px-8 md:pt-10">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div
          className={cn(
            "grid",
            items.length >= 5 ? "grid-cols-5" : items.length === 4 ? "grid-cols-4" : "grid-cols-2",
          )}
        >
          {items.slice(0, 5).map((i) => (
            <Link
              key={i.to}
              to={i.to}
              className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
              activeProps={{ className: "text-primary" }}
            >
              <i.icon className="size-6" /> {i.label}
            </Link>
          ))}
          {!can.staff(session.roles) && (
            <button
              onClick={() => supabase.auth.signOut()}
              className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
            >
              <LogOut className="size-6" /> Sortir
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
