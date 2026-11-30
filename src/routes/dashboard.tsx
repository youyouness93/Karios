import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard")({
  component: () => <Navigate to="/board/$category" params={{ category: "shears" }} replace />,
});
