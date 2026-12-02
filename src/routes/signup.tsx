import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { signupOrganization } from "@/lib/auth.functions";
import { rememberCompanyCode, slugify } from "@/lib/current-org";
import { KariosStackedLogo } from "@/components/brand/KariosLogo";

import { tx } from "@/lib/i18n";
export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: tx("Create your company — Karios") },
      { name: "description", content: "Start using Karios: breakdown alerts, technician dispatch and downtime KPIs for your plant." },
    ],
  }),
  component: SignupPage,
});

function timeZones(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (list?.length) return list;
  } catch {
    /* ignore */
  }
  return ["UTC", "America/Toronto", "America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/Paris", "Europe/London", "Africa/Casablanca"];
}

function SignupPage() {
  const signup = useServerFn(signupOrganization);
  const navigate = useNavigate();
  const router = useRouter();
  const zones = useMemo(timeZones, []);
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const [companyName, setCompanyName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [timezone, setTimezone] = useState(browserTz);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const effectiveSlug = slugTouched ? slug : slugify(companyName);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await signup({
        data: { companyName: companyName.trim(), slug: effectiveSlug, timezone, email: email.trim(), password },
      });
      rememberCompanyCode(r.slug);
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
      router.invalidate();
      navigate({ to: "/settings" });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <KariosStackedLogo className="mx-auto h-24" />
          <div className="space-y-1">
            <h1 className="text-2xl font-black tracking-tight">{tx("Create your company on Karios")}</h1>
            <p className="text-sm text-muted-foreground">
              {tx("You become its first administrator. You can then add machines, stations and technicians.")}
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{tx("Company / plant name")}</span>
            <input
              required
              autoFocus
              minLength={2}
              maxLength={120}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder={tx("Acme Steel – Plant 2")}
              className="w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{tx("Company code")}</span>
            <input
              required
              value={effectiveSlug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
              }}
              pattern="[a-z0-9][a-z0-9\-]{1,62}"
              autoCapitalize="none"
              spellCheck={false}
              className="w-full rounded-md border border-border bg-secondary px-3 py-2 font-mono"
            />
            <span className="block text-xs text-muted-foreground">
              {tx("Your team types it once on each shop-floor device (machines, stations, technicians, kiosk).")}
            </span>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{tx("Plant time zone")}</span>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-md border border-border bg-secondary px-3 py-2"
            >
              {(zones.includes(timezone) ? zones : [timezone, ...zones]).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </label>
          <hr className="border-border" />
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{tx("Your work email")}</span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{tx("Password")}</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-border bg-secondary px-3 py-2"
            />
            <span className="block text-xs text-muted-foreground">{tx("At least 8 characters.")}</span>
          </label>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <button
            type="submit"
            disabled={busy || companyName.trim().length < 2 || effectiveSlug.length < 2 || password.length < 8}
            className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
          >
            {busy ? tx("Creating…") : tx("Create company")}
          </button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {tx("Already have an account?")}
          <Link to="/auth" className="font-semibold text-foreground underline underline-offset-4">
            {tx("Sign in")}
          </Link>
        </p>
      </div>
    </div>
  );
}
