// Server-only push helpers (VAPID load + send loop). Do NOT import from client bundles.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
// Stale subscriptions are deleted by id; ids are unique across organizations,
// and the caller only ever passes subscriptions it loaded for one organization.

export type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };
export type SendResult = {
  ok: true;
  sent: number;
  failed: number;
  total: number;
  results: { endpointHost: string; status: number | "error"; statusText?: string }[];
};

function normalizeSubject(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (v.startsWith("mailto:") || v.startsWith("https://")) return v;
  if (v.includes("@")) return `mailto:${v}`;
  return "mailto:support@karios.app";
}

/** VAPID keys are platform-wide (one push identity for the whole app). */
export async function loadVapid(): Promise<
  { publicKey: string; privateKey: string; subject: string } | null
> {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: normalizeSubject(process.env.VAPID_SUBJECT) };
}

export async function sendToSubs(args: {
  subs: SubRow[];
  publicKey: string;
  privateKey: string;
  subject: string;
  title: string;
  body: string;
  url: string;
  tag?: string;
  requireInteraction?: boolean;
  /** Table the subscriptions came from, so expired ones are removed there. */
  staleTable?: "push_subscriptions" | "hq_push_subscriptions";
}): Promise<SendResult> {
  const { buildPushPayload } = await import("@block65/webcrypto-web-push");
  const message = {
    data: {
      title: args.title,
      body: args.body,
      url: args.url,
      tag: args.tag ?? null,
      requireInteraction: args.requireInteraction === true,
    },
    options: { ttl: 60 * 60 * 24, urgency: "high" as const },
  };
  let sent = 0;
  let failed = 0;
  const results: SendResult["results"] = [];
  const toDelete: string[] = [];
  await Promise.all(
    args.subs.map(async (s) => {
      const host = (() => {
        try {
          return new URL(s.endpoint).host;
        } catch {
          return "?";
        }
      })();
      try {
        const payload = await buildPushPayload(
          message,
          { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } },
          { subject: args.subject, publicKey: args.publicKey, privateKey: args.privateKey },
        );
        const res = await fetch(s.endpoint, {
          method: payload.method,
          headers: payload.headers,
          body: payload.body as unknown as BodyInit,
        });
        const ok = res.status >= 200 && res.status < 300;
        results.push({ endpointHost: host, status: res.status, statusText: res.statusText });
        if (ok) {
          sent++;
        } else {
          failed++;
          const errText = await res.text().catch(() => "");
          console.error(
            `[push] ${host} → ${res.status} ${res.statusText} ${errText.slice(0, 200)}`,
          );
          if (res.status === 404 || res.status === 410) toDelete.push(s.id);
        }
      } catch (err: unknown) {
        failed++;
        results.push({
          endpointHost: host,
          status: "error",
          statusText: String((err as Error)?.message ?? err),
        });
        console.error(`[push] ${host} → exception`, err);
      }
    }),
  );
  if (toDelete.length > 0) {
    await supabaseAdmin.from(args.staleTable ?? "push_subscriptions").delete().in("id", toDelete);
  }
  console.log(`[push] sent=${sent} failed=${failed} total=${args.subs.length}`);
  return { ok: true, sent, failed, total: args.subs.length, results };
}
