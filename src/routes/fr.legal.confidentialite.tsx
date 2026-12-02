import { createFileRoute } from "@tanstack/react-router";
import { Privacy, privacyHead } from "@/components/site/LegalPage";

export const Route = createFileRoute("/fr/legal/confidentialite")({
  head: () => privacyHead("fr"),
  component: () => <Privacy lang="fr" />,
});
