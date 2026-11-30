import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  bootstrapAdmin,
  getMachineLoginEmail,
  listLoginMachines,
  getTechnicianLoginEmail,
  listLoginTechnicians,
} from "@/lib/auth.functions";
import { rememberStation, getRememberedStationCode } from "@/lib/station-memory";
import { listStationsPublic, verifyStationPinFn } from "@/lib/stations.functions";
import mansteelLogo from "@/assets/mansteel-logo.png.asset.json";
import { useQuery } from "@tanstack/react-query";


export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in — Andon" }] }),
  component: AuthPage,
});

function AuthPage() {
  const [tab, setTab] = useState<"admin" | "machine" | "technician" | "station" | "executive">("machine");
  const navigate = useNavigate();
  const router = useRouter();
  const bootstrap = useServerFn(bootstrapAdmin);

  // A device remembered as a station goes straight back to its board
  useEffect(() => {
    const code = getRememberedStationCode();
    if (code) navigate({ to: "/station/$code", params: { code }, replace: true });
  }, [navigate]);

  // Idempotent admin bootstrap (no-op if admin already exists)
  useEffect(() => {
    bootstrap().catch((e) => console.warn("bootstrapAdmin:", e));
  }, [bootstrap]);

  // If already signed in, send away
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.invalidate();
        navigate({ to: "/" });
      }
    });
  }, [navigate, router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <img
            src={mansteelLogo.url}
            alt="Mansteel Rebar"
            className="mx-auto h-24 w-24 rounded-xl object-contain shadow-md"
          />
          <div className="space-y-1">
            <h1 className="text-3xl font-black uppercase tracking-wider">Andon</h1>
            <p className="text-sm text-muted-foreground">Mansteel Rebar · Sign in to continue</p>
          </div>
        </div>

        <div className="grid grid-cols-5 rounded-lg bg-secondary p-1 text-xs font-semibold">
          <button
            className={`py-2 rounded-md transition ${tab === "machine" ? "bg-background shadow" : "text-muted-foreground"}`}
            onClick={() => setTab("machine")}
          >
            Machine
          </button>
          <button
            className={`py-2 rounded-md transition ${tab === "station" ? "bg-background shadow" : "text-muted-foreground"}`}
            onClick={() => setTab("station")}
          >
            Station
          </button>
          <button
            className={`py-2 rounded-md transition ${tab === "technician" ? "bg-background shadow" : "text-muted-foreground"}`}
            onClick={() => setTab("technician")}
          >
            Technician
          </button>
          <button
            className={`py-2 rounded-md transition ${tab === "executive" ? "bg-background shadow" : "text-muted-foreground"}`}
            onClick={() => setTab("executive")}
          >
            Executive
          </button>
          <button
            className={`py-2 rounded-md transition ${tab === "admin" ? "bg-background shadow" : "text-muted-foreground"}`}
            onClick={() => setTab("admin")}
          >
            Admin
          </button>
        </div>

        {tab === "admin" ? (
          <PasswordLogin redirectTo="/" label="Sign in as admin" />
        ) : tab === "executive" ? (
          <PasswordLogin redirectTo="/executive" label="Sign in as executive" />
        ) : tab === "technician" ? (
          <TechnicianLogin />
        ) : tab === "station" ? (
          <StationLogin />
        ) : (
          <MachineLogin />
        )}
      </div>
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
    navigate({ to: redirectTo as never });
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Email</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Password</span>
        <input
          type="password"
          required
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
        {busy ? "Signing in…" : label}
      </button>
    </form>
  );
}

function MachineLogin() {
  const listFn = useServerFn(listLoginMachines);
  const emailFn = useServerFn(getMachineLoginEmail);
  const { data: machines, isLoading } = useQuery({
    queryKey: ["login-machines"],
    queryFn: () => listFn(),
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
        setErr("Invalid PIN");
        setBusy(false);
        return;
      }
      router.invalidate();
      navigate({ to: "/machine/$id", params: { id: Number(machineId) } });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Machine</span>
        <select
          required
          value={machineId ?? ""}
          onChange={(e) => setMachineId(e.target.value ? Number(e.target.value) : null)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        >
          <option value="" disabled>
            {isLoading ? "Loading…" : "Select a machine"}
          </option>
          {(machines ?? []).map((m) => (
            <option key={m.id} value={m.id} disabled={!m.hasPin}>
              {m.name} {m.hasPin ? "" : "(no PIN set)"}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">6-digit PIN</span>
        <input
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-center text-2xl tracking-[0.5em] font-mono"
          placeholder="••••••"
        />
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy || !machineId || pin.length !== 6}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? "Signing in…" : "Unlock machine"}
      </button>
    </form>
  );
}

function StationLogin() {
  const listFn = useServerFn(listStationsPublic);
  const verify = useServerFn(verifyStationPinFn);
  const { data: stations, isLoading } = useQuery({
    queryKey: ["login-stations"],
    queryFn: () => listFn(),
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
        setErr("Invalid PIN");
        setBusy(false);
        return;
      }
      const station = (stations ?? []).find((s) => s.id === stationId);
      if (station) rememberStation(station, pin);
      router.invalidate();
      navigate({ to: "/station/$code", params: { code: station?.code ?? "" } });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Station</span>
        <select
          required
          value={stationId}
          onChange={(e) => setStationId(e.target.value)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        >
          <option value="" disabled>
            {isLoading ? "Loading…" : "Select a station"}
          </option>
          {(stations ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Station PIN</span>
        <input
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          required
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-center text-2xl tracking-[0.5em] font-mono"
          placeholder="••••••"
        />
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy || !stationId || pin.length < 4}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? "Unlocking…" : "Unlock station"}
      </button>
      <p className="text-xs text-muted-foreground text-center">
        This device stays signed in to the station until someone presses Lock. Tip: set the station address
        (e.g. msrb.app/station/S1) as the browser's home page.
      </p>
    </form>
  );
}

function TechnicianLogin() {
  const listFn = useServerFn(listLoginTechnicians);
  const emailFn = useServerFn(getTechnicianLoginEmail);
  const { data: techs, isLoading } = useQuery({
    queryKey: ["login-technicians"],
    queryFn: () => listFn(),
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
        setErr("Invalid PIN");
        setBusy(false);
        return;
      }
      router.invalidate();
      navigate({ to: "/me" });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Technician</span>
        <select
          required
          value={techId}
          onChange={(e) => setTechId(e.target.value)}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2"
        >
          <option value="" disabled>
            {isLoading ? "Loading…" : "Select your name"}
          </option>
          {(techs ?? []).map((t) => (
            <option key={t.id} value={t.id} disabled={!t.hasAccount}>
              {t.name}
              {t.employeeId ? ` (${t.employeeId})` : ""}
              {t.hasAccount ? "" : " — no account yet"}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">6-digit PIN</span>
        <input
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-center text-2xl tracking-[0.5em] font-mono"
          placeholder="••••••"
        />
      </label>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button
        type="submit"
        disabled={busy || !techId || pin.length !== 6}
        className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-xs text-muted-foreground">
        Don't have a PIN? Ask your administrator to generate one for you.
      </p>
    </form>
  );
}
