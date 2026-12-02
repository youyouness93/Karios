import { createFileRoute } from "@tanstack/react-router";
import { Terms, termsHead } from "@/components/site/LegalPage";

export const Route = createFileRoute("/fr/legal/conditions")({
  head: () => termsHead("fr"),
  component: () => <Terms lang="fr" />,
});
