import { createFileRoute } from "@tanstack/react-router";
import { Privacy, privacyHead } from "@/components/site/LegalPage";

export const Route = createFileRoute("/legal/privacy")({
  head: () => privacyHead("en"),
  component: () => <Privacy lang="en" />,
});
