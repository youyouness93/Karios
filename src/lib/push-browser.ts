import {
  getVapidPublicKey,
  savePushSubscription,
  deletePushSubscription,
  saveAdminPushSubscription,
  deleteAdminPushSubscription,
} from "@/lib/push.functions";

const SW_PATH = "/sw.js";

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function isStandaloneInstalled(): boolean {
  if (typeof window === "undefined") return false;
  const mql = window.matchMedia?.("(display-mode: standalone)");
  // iOS Safari: navigator.standalone
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return !!(mql && mql.matches) || iosStandalone;
}

export function isPreviewEnv(): boolean {
  if (typeof window === "undefined") return true;
  if (window.self !== window.top) return true; // iframe (Lovable preview)
  const h = window.location.hostname;
  if (h.startsWith("id-preview--") || h.startsWith("preview--")) return true;
  if (h.endsWith("lovableproject.com") || h.endsWith("lovableproject-dev.com")) return true;
  return false;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.register(SW_PATH);
    await navigator.serviceWorker.ready;
    return reg;
  } catch (e) {
    console.warn("[push] sw register failed", e);
    return null;
  }
}

export async function unregisterServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  for (const r of regs) {
    if (r.active?.scriptURL?.endsWith(SW_PATH)) await r.unregister();
  }
}

export type PushStatus =
  | "unsupported"
  | "needs-install" // iOS, must be added to home screen first
  | "preview-blocked"
  | "denied"
  | "subscribed"
  | "unsubscribed";

export async function getPushStatus(): Promise<PushStatus> {
  if (!isPushSupported()) {
    // iOS Safari only supports push when installed to home screen.
    if (typeof window !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent) && !isStandaloneInstalled()) {
      return "needs-install";
    }
    return "unsupported";
  }
  if (isPreviewEnv()) return "preview-blocked";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration(SW_PATH);
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "subscribed" : "unsubscribed";
}

export async function subscribeToPush(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isPreviewEnv()) return { ok: false, error: "Push is disabled in preview. Open the published app on your phone." };
  if (!isPushSupported()) return { ok: false, error: "Notifications not supported on this device." };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, error: "Permission denied." };

  const reg = await ensureServiceWorker();
  if (!reg) return { ok: false, error: "Could not register notification service." };

  const { publicKey } = await getVapidPublicKey();
  if (!publicKey) return { ok: false, error: "Server VAPID key missing." };

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    });
  }
  const json = sub.toJSON();
  await savePushSubscription({
    data: {
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh ?? "",
      auth: json.keys?.auth ?? "",
      userAgent: navigator.userAgent,
    },
  });
  return { ok: true };
}

export async function unsubscribeFromPush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(SW_PATH);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    try {
      await deletePushSubscription({ data: { endpoint: sub.endpoint } });
    } catch (_) {}
    await sub.unsubscribe();
  }
}

/**
 * Force a clean re-subscription. Use this when the technician installed the PWA
 * AFTER subscribing in the browser — the old endpoint may not wake the installed
 * app when closed. Unsubscribes locally + on server, then subscribes fresh.
 */
export async function resetPushSubscription(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await unsubscribeFromPush();
    await unregisterServiceWorker();
  } catch (e) {
    console.warn("[push] reset cleanup failed", e);
  }
  return subscribeToPush();
}

/** Admin variant: same flow but saves subscription under user_id, not technician_id. */
export async function subscribeToPushAsAdmin(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isPreviewEnv()) return { ok: false, error: "Push is disabled in preview. Open the published app on your phone." };
  if (!isPushSupported()) return { ok: false, error: "Notifications not supported on this device." };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, error: "Permission denied." };

  const reg = await ensureServiceWorker();
  if (!reg) return { ok: false, error: "Could not register notification service." };

  const { publicKey } = await getVapidPublicKey();
  if (!publicKey) return { ok: false, error: "Server VAPID key missing." };

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    });
  }
  const json = sub.toJSON();
  await saveAdminPushSubscription({
    data: {
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh ?? "",
      auth: json.keys?.auth ?? "",
      userAgent: navigator.userAgent,
    },
  });
  return { ok: true };
}

export async function unsubscribeAdminFromPush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(SW_PATH);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    try {
      await deleteAdminPushSubscription({ data: { endpoint: sub.endpoint } });
    } catch (_) {}
    await sub.unsubscribe();
  }
}

