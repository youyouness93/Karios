import { createFileRoute } from "@tanstack/react-router";
import { Landing, landingHead } from "@/components/site/pages/Landing";

export const Route = createFileRoute("/")({
  head: () => landingHead("en"),
  component: () => <Landing lang="en" />,
});
