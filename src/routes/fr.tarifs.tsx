import { createFileRoute } from "@tanstack/react-router";
import { Pricing, pricingHead } from "@/components/site/pages/Pricing";

export const Route = createFileRoute("/fr/tarifs")({
  head: () => pricingHead("fr"),
  component: () => <Pricing lang="fr" />,
});
