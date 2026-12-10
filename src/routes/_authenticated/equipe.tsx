import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/nota/ui";

export const Route = createFileRoute("/_authenticated/equipe")({
  head: () => ({ meta: [{ title: "Équipe — Nota Coachings" }, { name: "description", content: "Équipe" }] }),
  component: () => (<><PageHeader title="Équipe" /><Empty>Cet écran arrive bientôt.</Empty></>),
});
