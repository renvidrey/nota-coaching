import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { BrandMark } from "@/components/nota/Brand";
import type { NavItem } from "@/lib/navigation";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/** Barre latérale navy : logo blanc, item actif souligné d'un filet orange. */
export function AppSidebar({ items, email }: { items: NavItem[]; email: string }) {
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-sidebar p-4 text-sidebar-foreground md:flex">
      <Link
        to="/"
        className="mb-8 flex items-center gap-2.5 rounded-xl px-2 py-1 transition-opacity hover:opacity-90"
      >
        <BrandMark tone="white" className="w-9 shrink-0" />
        <span className="text-[15px] font-bold leading-tight tracking-tight">
          Nota
          <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/50">
            Coachings
          </span>
        </span>
      </Link>

      <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/35">
        Navigation
      </p>
      <nav className="flex flex-1 flex-col gap-1">
        {items.map((i) => (
          <Link
            key={i.to}
            to={i.to}
            className="relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-accent"
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-orange transition-opacity",
                    isActive ? "opacity-100" : "opacity-0",
                  )}
                />
                <i.icon className={cn("size-5", isActive && "text-white")} />
                <span className={isActive ? "text-white" : undefined}>{i.label}</span>
              </>
            )}
          </Link>
        ))}
      </nav>

      <div className="mt-4 space-y-2 border-t border-sidebar-border pt-4">
        <div className="truncate px-3 text-xs text-sidebar-foreground/45">{email}</div>
        <button
          onClick={() => supabase.auth.signOut()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="size-5" /> Déconnexion
        </button>
      </div>
    </aside>
  );
}

/** Navigation basse mobile : icône et libellé actifs en émeraude. */
export function AppBottomNav({ items, canSignOut }: { items: NavItem[]; canSignOut: boolean }) {
  return (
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
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground data-[status=active]:font-semibold data-[status=active]:text-brand-emerald"
          >
            <i.icon className="size-6" /> {i.label}
          </Link>
        ))}
        {canSignOut && (
          <button
            onClick={() => supabase.auth.signOut()}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
          >
            <LogOut className="size-6" /> Sortir
          </button>
        )}
      </div>
    </nav>
  );
}
