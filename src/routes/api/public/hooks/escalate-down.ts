import { createFileRoute } from "@tanstack/react-router";
import { escalateStaleDowns } from "@/lib/tech-notify.functions";

export const Route = createFileRoute("/api/public/hooks/escalate-down")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Called every minute by the database scheduler (pg_cron + pg_net) with
        // the shared CRON_SECRET. The publishable key is public, so it is not
        // accepted here.
        const expected = process.env.CRON_SECRET;
        const given =
          request.headers.get("x-cron-secret") ??
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
          "";
        if (!expected || given.length !== expected.length || !timingSafeEqual(given, expected)) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        try {
          const result = await escalateStaleDowns();
          return Response.json({ ok: true, ...result });
        } catch (e) {
          console.error("[escalate-down] failed", e);
          return new Response(
            JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});

function timingSafeEqual(a: string, b: string): boolean {
  let m = 0;
  for (let i = 0; i < a.length; i++) m |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return m === 0;
}
