import { createFileRoute } from "@tanstack/react-router";
import { Pricing, pricingHead } from "@/components/site/pages/Pricing";

export const Route = createFileRoute("/pricing")({
  head: () => pricingHead("en"),
  component: () => <Pricing lang="en" />,
});
