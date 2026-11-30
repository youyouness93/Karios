import { createFileRoute } from "@tanstack/react-router";
import { escalateStaleDowns } from "@/lib/tech-notify.functions";

export const Route = createFileRoute("/api/public/hooks/escalate-down")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey");
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!apikey || !expected || apikey !== expected) {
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
