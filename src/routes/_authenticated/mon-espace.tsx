import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/nota/ui";

export const Route = createFileRoute("/_authenticated/mon-espace")({
  head: () => ({ meta: [{ title: "Mon espace — Nota Coachings" }, { name: "description", content: "Mon espace" }] }),
  component: () => (<><PageHeader title="Mon espace" /><Empty>Cet écran arrive bientôt.</Empty></>),
});
