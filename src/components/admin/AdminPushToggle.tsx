import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAdminNotificationPrefs, setAdminNotificationPrefs, sendAdminTestPush } from "@/lib/push.functions";
import { getPushStatus, subscribeToPushAsAdmin, unsubscribeAdminFromPush, type PushStatus } from "@/lib/push-browser";

export function AdminPushToggle() {
  const getPrefs = useServerFn(getAdminNotificationPrefs);
  const setPrefs = useServerFn(setAdminNotificationPrefs);
  const testPush = useServerFn(sendAdminTestPush);

  const [status, setStatus] = useState<PushStatus | "loading">("loading");
  const [enabled, setEnabled] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [s, p] = await Promise.all([getPushStatus(), getPrefs().catch(() => ({ notify_machine_down: false }))]);
      if (!mounted) return;
      setStatus(s);
      setEnabled(p.notify_machine_down);
    })();
    return () => {
      mounted = false;
    };
  }, [getPrefs]);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await subscribeToPushAsAdmin();
      if (!res.ok) {
        setMsg({ kind: "err", text: res.error });
        return;
      }
      await setPrefs({ data: { notify_machine_down: true } });
      setEnabled(true);
      setStatus("subscribed");
      setMsg({ kind: "ok", text: "Notifications turned on." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    try {
      await setPrefs({ data: { notify_machine_down: false } });
      await unsubscribeAdminFromPush();
      setEnabled(false);
      setStatus("unsubscribed");
      setMsg({ kind: "ok", text: "Notifications turned off." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function onTest() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await testPush();
      if ("ok" in res && res.ok) {
        setMsg({ kind: "ok", text: `Test sent (${res.sent}/${res.total}).` });
      } else {
        setMsg({ kind: "err", text: ("error" in res && res.error) || "Échec du test." });
      }
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  const blocked =
    status === "unsupported" || status === "needs-install" || status === "preview-blocked" || status === "denied";

  const blockedText =
    status === "unsupported"
      ? "Ce navigateur ne supporte pas les notifications push."
      : status === "needs-install"
        ? "Sur iOS, ajoute d'abord l'app à l'écran d'accueil, puis reviens ici."
        : status === "preview-blocked"
          ? "Les notifications sont désactivées en preview. Ouvre l'app publiée pour t'abonner."
          : status === "denied"
            ? "Autorisation refusée dans le navigateur. Autorise les notifications puis recharge."
            : "";

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Admin notifications</h2>
          <p className="text-sm text-muted-foreground">
            Receive a push notification in this browser whenever a machine goes DOWN.
          </p>
        </div>
        <div className="text-xs font-mono text-muted-foreground">
          {status === "loading" ? "…" : enabled ? "ON" : "OFF"}
        </div>
      </div>

      {blocked ? (
        <p className="text-sm text-destructive">{blockedText}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {enabled ? (
            <button
              onClick={turnOff}
              disabled={busy}
              className="px-4 py-2 rounded-md border border-border hover:bg-accent text-sm font-semibold disabled:opacity-50"
            >
              Turn off
            </button>
          ) : (
            <button
              onClick={turnOn}
              disabled={busy || status === "loading"}
              className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
            >
              {busy ? "…" : "Activer les alertes DOWN"}
            </button>
          )}
          <button
            onClick={onTest}
            disabled={busy || !enabled}
            className="px-4 py-2 rounded-md border border-border hover:bg-accent text-sm disabled:opacity-50"
          >
            Send a test
          </button>
        </div>
      )}

      {msg && <p className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>{msg.text}</p>}
    </section>
  );
}
