import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { hasKioskPin, verifyKioskPin } from "@/lib/kiosk.functions";

export function KioskLock({ onUnlock }: { onUnlock: () => void }) {
  const verify = useServerFn(verifyKioskPin);
  const checkHas = useServerFn(hasKioskPin);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [noPin, setNoPin] = useState(false);

  useEffect(() => {
    checkHas().then((r) => setNoPin(!r.hasPin)).catch(() => {});
  }, [checkHas]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await verify({ data: { pin } });
      if (r.ok) {
        try { localStorage.setItem("kiosk_unlocked", "1"); } catch {/* ignore */}
        onUnlock();
      } else if (r.reason === "no_pin") {
        setErr("No kiosk PIN configured. Ask the admin to set one in Settings.");
      } else {
        setErr("Wrong PIN");
        setPin("");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <form onSubmit={submit} className="flex flex-col items-center gap-5 w-full max-w-xs">
        <h1 className="text-2xl font-black uppercase tracking-widest">Kiosk</h1>
        <p className="text-sm text-muted-foreground text-center">
          Enter the kiosk PIN to view the live Andon board.
        </p>
        <input
          autoFocus
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className="w-full text-center text-3xl font-mono tracking-[0.5em] tabular-nums bg-secondary border-2 border-border rounded-lg py-3"
          placeholder="••••"
        />
        {err && <p className="text-sm text-destructive">{err}</p>}
        {noPin && !err && (
          <p className="text-xs text-[color:var(--status-amber-solid)]">No PIN is set yet. The admin must configure it.</p>
        )}
        <button
          type="submit"
          disabled={busy || pin.length < 4}
          className="w-full rounded-md bg-primary text-primary-foreground font-bold py-2.5 disabled:opacity-50"
        >
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
    </div>
  );
}
