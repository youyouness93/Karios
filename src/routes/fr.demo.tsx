import { createFileRoute } from "@tanstack/react-router";
import { Demo, demoHead } from "@/components/site/pages/Demo";

export const Route = createFileRoute("/fr/demo")({
  head: () => demoHead("fr"),
  component: () => <Demo lang="fr" />,
});
