import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/nota/ui";

export const Route = createFileRoute("/_authenticated/import")({
  head: () => ({ meta: [{ title: "Import des membres — Nota Coachings" }, { name: "description", content: "Import des membres" }] }),
  component: () => (<><PageHeader title="Import des membres" /><Empty>Cet écran arrive bientôt.</Empty></>),
});
