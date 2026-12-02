import { createFileRoute } from "@tanstack/react-router";
import { Terms, termsHead } from "@/components/site/LegalPage";

export const Route = createFileRoute("/legal/terms")({
  head: () => termsHead("en"),
  component: () => <Terms lang="en" />,
});
