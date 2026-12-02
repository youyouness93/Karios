import { createFileRoute } from "@tanstack/react-router";
import { Landing, landingHead } from "@/components/site/pages/Landing";

export const Route = createFileRoute("/fr/")({
  head: () => landingHead("fr"),
  component: () => <Landing lang="fr" />,
});
