import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth } from "./org-middleware";

const schema = z.object({
  machineId: z.number().int(),
  machineName: z.string().min(1).max(200),
  problemType: z.string().max(200).optional(),
  machineArea: z.string().max(200).optional(),
  technicians: z.array(z.string().max(200)).max(10).default([]),
  repairDescription: z.string().max(2000),
  closureNotes: z.string().max(2000).optional(),
  breakdownAt: z.string(),
  acknowledgedAt: z.string(),
  closedAt: z.string(),
  downtimeMinutes: z.number().int().nonnegative(),
});

// Signed-in users only (machine, technician or admin of the organization).
export const syncToMaintainx = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data: unknown) => ({ __raw: data }))
  .handler(async ({ data, context }) => {
    try {
      const parsed = schema.safeParse((data as { __raw: unknown }).__raw);
      if (!parsed.success) {
        const msg = parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        console.error("[maintainx] validation failed:", msg);
        return { ok: false as const, error: `Validation: ${msg}` };
      }
      // Load server-only module inside the handler — `.server.ts` files are
      // blocked from client bundles and `.functions.ts` ships to the client
      // (only handler bodies are stripped), so this MUST be a dynamic import.
      const { createAndCloseMaintainxWorkOrder } = await import("./maintainx.server");
      const result = await createAndCloseMaintainxWorkOrder(context.db, parsed.data);
      if (!result.ok) console.error("[maintainx] api error:", result.error);
      else console.log("[maintainx] created+closed wo", result.workOrderId);
      return result;
    } catch (e) {
      const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
      console.error("[maintainx] handler exception:", msg);
      return { ok: false as const, error: msg };
    }
  });
