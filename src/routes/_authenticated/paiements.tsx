import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/nota/ui";

export const Route = createFileRoute("/_authenticated/paiements")({
  head: () => ({ meta: [{ title: "Paiements — Nota Coachings" }, { name: "description", content: "Paiements" }] }),
  component: () => (<><PageHeader title="Paiements" /><Empty>Cet écran arrive bientôt.</Empty></>),
});
