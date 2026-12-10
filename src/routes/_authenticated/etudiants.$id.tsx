import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/nota/ui";

export const Route = createFileRoute("/_authenticated/etudiants/$id")({
  head: () => ({ meta: [{ title: "Fiche étudiant — Nota Coachings" }, { name: "description", content: "Fiche étudiant" }] }),
  component: () => (<><PageHeader title="Fiche étudiant" /><Empty>Cet écran arrive bientôt.</Empty></>),
});
