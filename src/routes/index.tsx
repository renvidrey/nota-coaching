import { createFileRoute, redirect } from "@tanstack/react-router";
import { loadSession, can } from "@/lib/session";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Nota Coachings" },
      { name: "description", content: "Ventes, paiements et reçus de Nota Coachings." },
      { property: "og:title", content: "Nota Coachings" },
      { property: "og:description", content: "Ventes, paiements et reçus de Nota Coachings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async () => {
    const s = await loadSession();
    if (!s) throw redirect({ to: "/auth" });
    throw redirect({
      to: can.finance(s.roles) ? "/tableau" : can.staff(s.roles) ? "/promos" : "/mon-espace",
    });
  },
  component: () => null,
});
