import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/nota/ui";

export const Route = createFileRoute("/_authenticated/abonnements")({
  head: () => ({ meta: [{ title: "Abonnements à relancer — Nota Coachings" }, { name: "description", content: "Abonnements à relancer" }] }),
  component: () => (<><PageHeader title="Abonnements à relancer" /><Empty>Cet écran arrive bientôt.</Empty></>),
});
