import { createServerFn } from "@tanstack/react-start";
import { requireOrgAuth, assertAdmin } from "./org-middleware";

/** Admin-only: which optional integrations this server offers. */
export const getIntegrationsAdmin = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    return {
      googleSheets: { available: Boolean(process.env.LOVABLE_API_KEY && process.env.GOOGLE_SHEETS_API_KEY) },
    };
  });
