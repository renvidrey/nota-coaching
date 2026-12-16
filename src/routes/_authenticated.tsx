import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSession, can } from "@/lib/session";
import { AppBottomNav, AppSidebar } from "@/components/nota/AppSidebar";
import { IdleLogout } from "@/components/nota/IdleLogout";
import { navFor } from "@/lib/navigation";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const session = await loadSession();
    if (!session) throw redirect({ to: "/auth" });
    return { session };
  },
  component: Layout,
});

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
    <div className="min-h-screen bg-background pb-24 md:pb-0 md:pl-60">
      <AppSidebar items={items} email={session.email} />
      <main className="mx-auto max-w-3xl px-4 pt-6 md:px-8 md:pt-10">
        <Outlet />
      </main>
      <AppBottomNav items={items} canSignOut={!can.staff(session.roles)} />
      <IdleLogout />
    </div>
  );
}
