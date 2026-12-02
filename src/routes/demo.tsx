import { createFileRoute } from "@tanstack/react-router";
import { Demo, demoHead } from "@/components/site/pages/Demo";

export const Route = createFileRoute("/demo")({
  head: () => demoHead("en"),
  component: () => <Demo lang="en" />,
});
