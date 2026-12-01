import { createFileRoute, redirect } from "@tanstack/react-router";

// Old address of the demo request list; it now lives in Karios HQ.
export const Route = createFileRoute("/leads")({
  beforeLoad: () => {
    throw redirect({ to: "/hq/leads" });
  },
});
