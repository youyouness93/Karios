import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { hasKioskPin, verifyKioskPin } from "@/lib/kiosk.functions";
import { getCompanyCode } from "@/lib/current-org";
import { KariosStackedLogo } from "@/components/brand/KariosLogo";

import { tx } from "@/lib/i18n";
export type KioskSession = { org: string; pin: string; name: string; timezone: string };

const KEY = "karios_kiosk";

export function readKioskSession(): KioskSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<KioskSession>;
    return s.org && s.pin ? { org: s.org, pin: s.pin, name: s.name ?? s.org, timezone: s.timezone ?? "UTC" } : null;
  } catch {
    return null;
  }
}

export function clearKioskSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Unlock screen: company code (from ?org= or remembered) + kiosk PIN. */
export function KioskLock({ onUnlock }: { onUnlock: (s: KioskSession) => void }) {
  const verify = useServerFn(verifyKioskPin);
  const checkHas = useServerFn(hasKioskPin);
  const [org, setOrg] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [noPin, setNoPin] = useState(false);

  useEffect(() => {
    setOrg(getCompanyCode() ?? "");
  }, []);

  useEffect(() => {
    const code = org.trim().toLowerCase();
    if (code.length < 2) return;
    let alive = true;
    checkHas({ data: { orgSlug: code } })
      .then((r) => alive && setNoPin(r.exists && !r.hasPin))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [org, checkHas]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr(null);
    const code = org.trim().toLowerCase();
    try {
      const r = await verify({ data: { orgSlug: code, pin } });
      if (r.ok) {
        const session: KioskSession = { org: code, pin, name: r.name, timezone: r.timezone };
        try {
          localStorage.setItem(KEY, JSON.stringify(session));
        } catch {
          /* ignore */
        }
        onUnlock(session);
      } else if (r.reason === "no_org") {
        setErr(tx("Unknown company code"));
      } else {
        setErr(tx("Wrong PIN"));
        setPin("");
      }
    } catch (e) {
      setErr(e instanceof Error ? tx(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <form onSubmit={submit} className="flex flex-col items-center gap-5 w-full max-w-xs">
        <KariosStackedLogo tone="light" className="h-24" />
        <h1 className="text-2xl font-black uppercase tracking-widest">{tx("Kiosk")}</h1>
        <p className="text-sm text-muted-foreground text-center">
          {tx("Enter your company code and the kiosk PIN to show the live board.")}
        </p>
        <input
          required
          value={org}
          onChange={(e) => setOrg(e.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          placeholder={tx("Company code")}
          aria-label={tx("Company code")}
          className="w-full text-center rounded-lg border-2 border-border bg-secondary py-2 font-mono"
        />
        <input
          autoFocus
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          value={pin}
          aria-label={tx("Kiosk PIN")}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className="w-full text-center text-3xl font-mono tracking-[0.5em] tabular-nums bg-secondary border-2 border-border rounded-lg py-3"
          placeholder="••••"
        />
        {err && <p className="text-sm text-destructive">{err}</p>}
        {noPin && !err && (
          <p className="text-xs text-[color:var(--status-amber-solid)]">{tx("No PIN is set yet. The admin must configure it.")}</p>
        )}
        <button
          type="submit"
          disabled={busy || pin.length < 4 || org.trim().length < 2}
          className="w-full rounded-md bg-primary text-primary-foreground font-bold py-2.5 disabled:opacity-50"
        >
          {busy ? tx("Checking…") : tx("Unlock")}
        </button>
      </form>
    </div>
  );
}
