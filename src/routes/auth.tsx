import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  getMachineLoginEmail,
  getPublicOrganization,
  getTechnicianLoginEmail,
  isSignupEnabled,
  listLoginMachines,
  listLoginTechnicians,
} from "@/lib/auth.functions";
import { rememberStation, getRememberedStation } from "@/lib/station-memory";
import { listStationsPublic, verifyStationPinFn } from "@/lib/stations.functions";
import { forgetCompanyCode, getCompanyCode, rememberCompanyCode } from "@/lib/current-org";
import { KariosStackedLogo } from "@/components/brand/KariosLogo";

import { tx } from "@/lib/i18n";
import { useCompanyLanguage } from "@/lib/i18n/sync";
export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: tx("Sign in — Karios") }] }),
  component: AuthPage,
});

type Tab = "admin" | "machine" | "technician" | "station" | "executive";
const PIN_TABS: Tab[] = ["machine", "station", "technician"];

function AuthPage() {
  const [code, setCode] = useState<string | null>(null);
  useCompanyLanguage(code);
  const [tab, setTab] = useState<Tab>("admin");
  const navigate = useNavigate();
  const router = useRouter();
  const signupFn = useServerFn(isSignupEnabled);
  const { data: signup } = useQuery({ queryKey: ["signup-enabled"], queryFn: () => signupFn() });

  // Company code: ?org=... or remembered on this device. Devices that know
  // their company start on the PIN tabs; others start on email sign-in.
  useEffect(() => {
    const c = getCompanyCode();
    setCode(c);
    if (c) setTab("machine");
  }, []);

  // A device remembered as a station goes straight back to its board
  useEffect(() => {
    const s = getRememberedStation();
    if (s) navigate({ to: "/station/$org/$code", params: { org: s.org, code: s.code }, replace: true });
  }, [navigate]);

  // If already signed in, send away
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.invalidate();
        navigate({ to: (takeAfterAuth() ?? "/app") as never });
      }
    });
  }, [navigate, router]);

  const needsCode = PIN_TABS.includes(tab);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <KariosStackedLogo className="mx-auto h-28" />
          <p className="text-sm text-muted-foreground">{tx("Sign in to continue")}</p>
        </div>

        <div className="grid grid-cols-5 rounded-lg bg-secondary p-1 text-xs font-semibold">
          {(
            [
              ["admin", "Admin"],
              ["machine", "Machine"],
              ["station", "Station"],
              ["technician", "Technician"],
              ["executive", "Executive"],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`py-2 rounded-md transition ${tab === key ? "bg-background shadow" : "text-muted-foreground"}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {needsCode && !code ? (
          <CompanyCodeForm
            onDone={(c) => {
              rememberCompanyCode(c);
              setCode(c);
            }}
          />
        ) : (
          <>
            {needsCode && code && (
              <CompanyBanner
                code={code}
                onChange={() => {
                  forgetCompanyCode();
                  setCode(null);
                }}
              />
            )}
            {tab === "admin" ? (
              <PasswordLogin redirectTo="/app" label={tx("Sign in as admin")} />
            ) : tab === "executive" ? (
              <PasswordLogin redirectTo="/executive" label={tx("Sign in as executive")} />
            ) : tab === "technician" ? (
              <TechnicianLogin orgSlug={code!} />
            ) : tab === "station" ? (
              <StationLogin orgSlug={code!} />
            ) : (
              <MachineLogin orgSlug={code!} />
            )}
          </>
        )}

        {signup?.enabled && (
          <p className="text-center text-sm text-muted-foreground">
            {tx("New to Karios?")}
            <Link to="/signup" className="font-semibold text-foreground underline underline-offset-4">
              {tx("Create your company account")}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

function CompanyCodeForm({ onDone }: { onDone: (code: string) => void }) {
  const lookup = useServerFn(getPublicOrganization);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = value.trim().toLowerCase();
    if (c.length < 2) return;
    setBusy(true);
    setErr(null);
    try {
      const org = await lookup({ data: { orgSlug: c } });
      if (!org) setErr(tx("Unknown company code. Ask your administrator for it."));
      else onDone(org.slug);
    } catch (e) {
      setErr(e instanceof Error ? tx(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("Company code")}</span>
        <input
          autoFocus
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={tx("e.g. acme-steel")}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        />
        <span className="block text-xs text-muted-foreground">
          {tx("Shown in Settings by your administrator. This device remembers it.")}
        </span>
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy || value.trim().length < 2}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? tx("Checking…") : tx("Continue")}
      </button>
    </form>
  );
}

function CompanyBanner({ code, onChange }: { code: string; onChange: () => void }) {
  const lookup = useServerFn(getPublicOrganization);
  const { data: org } = useQuery({
    queryKey: ["public-org", code],
    queryFn: () => lookup({ data: { orgSlug: code } }),
  });
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2 text-sm">
      <span className="min-w-0 truncate">
        <span className="text-muted-foreground">{tx("Company:")}{" "}</span>
        <span className="font-semibold">{org === undefined ? code : (org?.name ?? tx("{0} (unknown)", [code]))}</span>
      </span>
      <button type="button" onClick={onChange} className="shrink-0 text-xs font-semibold underline underline-offset-4">
        {tx("Change")}
      </button>
    </div>
  );
}

function PasswordLogin({ redirectTo, label }: { redirectTo: string; label: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    router.invalidate();
    navigate({ to: (takeAfterAuth() ?? redirectTo) as never });
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("Email")}</span>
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        />
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? tx("Signing in…") : label}
      </button>
    </form>
  );
}

function PinInput({ value, onChange, length = 6 }: { value: string; onChange: (v: string) => void; length?: number }) {
  return (
    <input
      inputMode="numeric"
      pattern={length === 6 ? "[0-9]{6}" : "[0-9]*"}
      maxLength={length}
      required
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
      className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-center text-2xl tracking-[0.5em] font-mono"
      placeholder="••••••"
    />
  );
}

function MachineLogin({ orgSlug }: { orgSlug: string }) {
  const listFn = useServerFn(listLoginMachines);
  const emailFn = useServerFn(getMachineLoginEmail);
  const { data: machines, isLoading, error: listErr } = useQuery({
    queryKey: ["login-machines", orgSlug],
    queryFn: () => listFn({ data: { orgSlug } }),
  });

  const [machineId, setMachineId] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!machineId || pin.length !== 6) return;
    setBusy(true);
    setErr(null);
    try {
      const { email } = await emailFn({ data: { machineId } });
      const { error } = await supabase.auth.signInWithPassword({ email, password: pin });
      if (error) {
        setErr(tx("Invalid PIN"));
        setBusy(false);
        return;
      }
      router.invalidate();
      navigate({ to: "/machine/$id", params: { id: Number(machineId) } });
    } catch (e) {
      setErr(e instanceof Error ? tx(e.message) : String(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("Machine")}</span>
        <select
          required
          value={machineId ?? ""}
          onChange={(e) => setMachineId(e.target.value ? Number(e.target.value) : null)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        >
          <option value="" disabled>
            {isLoading ? tx("Loading…") : tx("Select a machine")}
          </option>
          {(machines ?? []).map((m) => (
            <option key={m.id} value={m.id} disabled={!m.hasPin}>
              {m.name} {m.hasPin ? "" : tx("(no PIN set)")}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("6-digit PIN")}</span>
        <PinInput value={pin} onChange={setPin} />
      </label>
      {(err || listErr) && <p className="text-sm text-destructive">{err ?? (listErr as Error).message}</p>}
      <button
        type="submit"
        disabled={busy || !machineId || pin.length !== 6}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? tx("Signing in…") : tx("Unlock machine")}
      </button>
    </form>
  );
}

function StationLogin({ orgSlug }: { orgSlug: string }) {
  const listFn = useServerFn(listStationsPublic);
  const verify = useServerFn(verifyStationPinFn);
  const { data: stations, isLoading } = useQuery({
    queryKey: ["login-stations", orgSlug],
    queryFn: () => listFn({ data: { orgSlug } }),
  });

  const [stationId, setStationId] = useState<string>("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!stationId || pin.length < 4) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await verify({ data: { stationId, pin } });
      if (!r.ok) {
        setErr(tx("Invalid PIN"));
        setBusy(false);
        return;
      }
      const station = (stations ?? []).find((s) => s.id === stationId);
      if (!station) throw new Error(tx("Station not found"));
      rememberStation({ ...station, org: orgSlug }, pin);
      router.invalidate();
      navigate({ to: "/station/$org/$code", params: { org: orgSlug, code: station.code } });
    } catch (e) {
      setErr(e instanceof Error ? tx(e.message) : String(e));
      setBusy(false);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.host : "";
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("Station")}</span>
        <select
          required
          value={stationId}
          onChange={(e) => setStationId(e.target.value)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        >
          <option value="" disabled>
            {isLoading ? tx("Loading…") : tx("Select a station")}
          </option>
          {(stations ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("Station PIN")}</span>
        <PinInput value={pin} onChange={setPin} />
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy || !stationId || pin.length < 4}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? tx("Unlocking…") : tx("Unlock station")}
      </button>
      <p className="text-xs text-muted-foreground text-center">
        {tx("This device stays signed in to the station until someone presses Lock. Tip: set the station address (e.g. {0}/station/{1}/S1) as the browser's home page.", [origin, orgSlug])}
      </p>
    </form>
  );
}

function TechnicianLogin({ orgSlug }: { orgSlug: string }) {
  const listFn = useServerFn(listLoginTechnicians);
  const emailFn = useServerFn(getTechnicianLoginEmail);
  const { data: techs, isLoading } = useQuery({
    queryKey: ["login-technicians", orgSlug],
    queryFn: () => listFn({ data: { orgSlug } }),
  });

  const [techId, setTechId] = useState<string>("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!techId || pin.length !== 6) return;
    setBusy(true);
    setErr(null);
    try {
      const { email } = await emailFn({ data: { technicianId: techId } });
      const { error } = await supabase.auth.signInWithPassword({ email, password: pin });
      if (error) {
        setErr(tx("Invalid PIN"));
        setBusy(false);
        return;
      }
      router.invalidate();
      navigate({ to: "/me" });
    } catch (e) {
      setErr(e instanceof Error ? tx(e.message) : String(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("Technician")}</span>
        <select
          required
          value={techId}
          onChange={(e) => setTechId(e.target.value)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        >
          <option value="" disabled>
            {isLoading ? tx("Loading…") : tx("Select your name")}
          </option>
          {(techs ?? []).map((t) => (
            <option key={t.id} value={t.id} disabled={!t.hasAccount}>
              {t.name}
              {t.employeeId ? ` (${t.employeeId})` : ""}
              {t.hasAccount ? "" : tx(" — no account yet")}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{tx("6-digit PIN")}</span>
        <PinInput value={pin} onChange={setPin} />
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy || !techId || pin.length !== 6}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? tx("Signing in…") : tx("Sign in")}
      </button>
      <p className="text-xs text-muted-foreground">
        {tx("Don't have a PIN? Ask your administrator to generate one for you.")}
      </p>
    </form>
  );
}

/** Page to return to after signing in (set when an HQ page asked for a sign-in). */
function takeAfterAuth(): string | null {
  try {
    const v = sessionStorage.getItem("karios_after_auth");
    if (v) sessionStorage.removeItem("karios_after_auth");
    return v && v.startsWith("/hq") ? v : null;
  } catch {
    return null;
  }
}
