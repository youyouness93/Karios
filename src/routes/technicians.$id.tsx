import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Clock, Calendar as CalIcon, Coffee, Wrench, AlertCircle, CheckCircle2, Pencil, CalendarPlus, FileText, KeyRound, IdCard, Briefcase, Phone, Mail } from "lucide-react";
import {
  useTechnicians,
  useTechnicianBreaks,
  useTechnicianExceptions,
  useExceptionBreaks,
} from "@/hooks/use-technicians";
import { fetchRepairHistoryForTechnician, formatDuration } from "@/lib/andon";
import { fetchLicenseTypes, fetchTechnicianLicenses } from "@/lib/licenses";
import { LicenseCard } from "@/components/licenses/LicenseCard";
import { adminUpdateTechnician, setTechnicianPin } from "@/lib/auth.functions";
import {
  DAY_KEYS,
  DAY_SHORT,
  formatHm,
  toDateKey,
} from "@/lib/technicians";

export const Route = createFileRoute("/technicians/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `Technician — Karios` },
      { name: "description", content: `Profile, schedule, breaks and history for technician ${params.id}.` },
    ],
  }),
  component: TechnicianProfilePage,
  errorComponent: ({ error }) => (
    <div className="p-6 text-destructive">Failed to load technician: {error instanceof Error ? error.message : String(error)}</div>
  ),
  notFoundComponent: () => (
    <div className="p-6">
      <p className="text-muted-foreground">Technician not found.</p>
      <Link to="/technicians" className="text-primary underline">Back to technicians</Link>
    </div>
  ),
});

type RangeKey = "7d" | "30d" | "90d";
const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "7d", label: "7 days", days: 7 },
  { key: "30d", label: "30 days", days: 30 },
  { key: "90d", label: "90 days", days: 90 },
];

function TechnicianProfilePage() {
  const { id } = Route.useParams();
  const { data: technicians, isLoading } = useTechnicians();
  const { data: breaks } = useTechnicianBreaks();
  const { data: exceptionsAll } = useTechnicianExceptions();
  const [range, setRange] = useState<RangeKey>("30d");

  const tech = useMemo(
    () => (technicians ?? []).find((t) => t.id === id),
    [technicians, id],
  );

  if (!isLoading && !tech) throw notFound();
  if (!tech) {
    return <div className="min-h-screen p-6 text-muted-foreground">Loading…</div>;
  }

  const techBreaks = useMemo(
    () => (breaks ?? []).filter((b) => b.technician_id === tech.id)
      .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [breaks, tech.id],
  );

  const todayKey = toDateKey(new Date());
  const upcomingExceptions = useMemo(
    () => (exceptionsAll ?? [])
      .filter((e) => e.technician_id === tech.id && e.date >= todayKey)
      .sort((a, b) => a.date.localeCompare(b.date)),
    [exceptionsAll, tech.id, todayKey],
  );
  const upcomingIds = useMemo(() => upcomingExceptions.map((e) => e.id), [upcomingExceptions]);
  const { data: upcomingExBreaks } = useExceptionBreaks(upcomingIds);
  const exBreaksMap = useMemo(() => {
    const m = new Map<string, { label: string; start_time: string; end_time: string }[]>();
    (upcomingExBreaks ?? []).forEach((b) => {
      const arr = m.get(b.exception_id) ?? [];
      arr.push(b);
      m.set(b.exception_id, arr);
    });
    return m;
  }, [upcomingExBreaks]);

  const days = RANGES.find((r) => r.key === range)!.days;
  const { from, to } = useMemo(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const f = new Date(t); f.setDate(f.getDate() - (days - 1));
    return { from: f, to: t };
  }, [days]);

  const historyQuery = useQuery({
    queryKey: ["tech-history", tech.name, days],
    queryFn: () => fetchRepairHistoryForTechnician(tech.name, from, to),
    staleTime: 60_000,
  });
  const history = historyQuery.data ?? [];

  const stats = useMemo(() => {
    const count = history.length;
    const totalMin = history.reduce((s, r) => s + (r.total_downtime_minutes || 0), 0);
    const avgMin = count > 0 ? Math.round(totalMin / count) : 0;
    const uniqueMachines = new Set(history.map((r) => r.machine_id)).size;
    return { count, totalMin, avgMin, uniqueMachines };
  }, [history]);

  const workingDays = DAY_KEYS.map((k, i) => (tech[k] ? DAY_SHORT[i] : null)).filter(Boolean) as string[];

  return (
    <div className="min-h-screen flex flex-col p-3 gap-4 sm:p-6 sm:gap-6 max-w-6xl mx-auto w-full">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3">
        <Link to="/technicians" title="Back" className="shrink-0 p-2 rounded-md hover:bg-secondary">
          <ArrowLeft className="size-5" />
        </Link>
        <div
          className="size-14 sm:size-16 rounded-full flex items-center justify-center text-white font-black text-xl shrink-0"
          style={{ backgroundColor: tech.color }}
        >
          {tech.initials}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl sm:text-3xl font-black tracking-wider uppercase">
            {tech.name}
          </h1>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className={`inline-block size-2 rounded-full ${tech.active ? "bg-status-running" : "bg-muted-foreground"}`} />
            {tech.active ? "Active" : "Inactive"}
          </div>
        </div>
        <Link
          to="/technicians"
          className="inline-flex items-center gap-2 rounded-lg bg-secondary text-secondary-foreground px-3 py-2 text-sm font-semibold hover:opacity-90"
        >
          <Pencil className="size-4" /> Manage
        </Link>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Schedule */}
        <section className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Clock className="size-4" /> Schedule
          </h2>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black">{formatHm(tech.shift_start)}</span>
            <span className="text-muted-foreground">→</span>
            <span className="text-2xl font-black">{formatHm(tech.shift_end)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DAY_SHORT.map((d, i) => {
              const works = tech[DAY_KEYS[i]];
              return (
                <span
                  key={d}
                  className={`px-2 py-1 rounded text-xs font-semibold ${
                    works ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground/60"
                  }`}
                >
                  {d}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Works {workingDays.length} day{workingDays.length !== 1 ? "s" : ""} per week.
          </p>
        </section>

        {/* Breaks */}
        <section className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Coffee className="size-4" /> Recurring breaks
          </h2>
          {techBreaks.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">No breaks scheduled.</p>
          ) : (
            <ul className="space-y-2">
              {techBreaks.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 rounded-lg bg-amber-500/10 px-3 py-2">
                  <span className="font-semibold text-sm">{b.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatHm(b.start_time)} – {formatHm(b.end_time)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Upcoming exceptions */}
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <CalIcon className="size-4" /> Upcoming exceptions
          </h2>
          <Link to="/technicians/planning" className="text-xs text-primary hover:underline">
            View planning →
          </Link>
        </div>
        {upcomingExceptions.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">No upcoming exceptions.</p>
        ) : (
          <ul className="divide-y divide-border">
            {upcomingExceptions.slice(0, 8).map((e) => {
              const exBks = exBreaksMap.get(e.id) ?? [];
              return (
                <li key={e.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-bold tabular-nums">{formatDate(e.date)}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 px-2 py-0.5 uppercase tracking-wider">
                    <AlertCircle className="size-3" /> {kindLabel(e.kind)}
                  </span>
                  {(e.shift_start || e.shift_end) && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatHm(e.shift_start ?? tech.shift_start)} → {formatHm(e.shift_end ?? tech.shift_end)}
                    </span>
                  )}
                  {exBks.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      · {exBks.length} break{exBks.length > 1 ? "s" : ""}
                    </span>
                  )}
                  {e.reason && <span className="text-xs text-muted-foreground">— {e.reason}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Admin: profile + account */}
      <AdminProfileSection tech={tech} />

      {/* Admin: licenses */}
      <AdminLicensesSection technicianId={tech.id} />



      {/* History */}
      <section className="rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Wrench className="size-4" /> Intervention history
          </h2>
          <div className="inline-flex rounded-md bg-secondary p-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`px-3 py-1 text-xs font-semibold rounded ${
                  range === r.key ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          <Kpi label="Interventions" value={String(stats.count)} icon={<CheckCircle2 className="size-4" />} />
          <Kpi label="Total time" value={stats.totalMin > 0 ? formatDuration(stats.totalMin) : "—"} icon={<Clock className="size-4" />} />
          <Kpi label="Avg / repair" value={stats.avgMin > 0 ? formatDuration(stats.avgMin) : "—"} icon={<Wrench className="size-4" />} />
          <Kpi label="Machines" value={String(stats.uniqueMachines)} icon={<CalendarPlus className="size-4" />} />
        </div>

        {/* Recent list */}
        {historyQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading history…</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">No interventions in this range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="py-2 pr-3">Closed</th>
                  <th className="py-2 pr-3">Machine</th>
                  <th className="py-2 pr-3">Problem</th>
                  <th className="py-2 pr-3 text-right">Downtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.slice(0, 50).map((r) => (
                  <tr key={r.id} className="hover:bg-secondary/40">
                    <td className="py-2 pr-3 tabular-nums whitespace-nowrap">
                      {formatDateTime(r.closed_at)}
                    </td>
                    <td className="py-2 pr-3">
                      <Link
                        to="/machine/$id"
                        params={{ id: Number(r.machine_id) }}
                        className="font-semibold text-primary hover:underline"
                      >
                        #{r.machine_id}
                      </Link>
                      {r.machine_area && (
                        <span className="text-xs text-muted-foreground"> · {r.machine_area}</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 max-w-[28ch] truncate" title={r.repair_description}>
                      {r.problem_type ? <span className="font-medium">{r.problem_type}</span> : null}
                      {r.problem_type && r.repair_description ? " · " : null}
                      <span className="text-muted-foreground">{r.repair_description}</span>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold">
                      {formatDuration(r.total_downtime_minutes || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {history.length > 50 && (
              <p className="text-xs text-muted-foreground mt-2">
                Showing 50 of {history.length} interventions.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-background/50 p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
        {icon}
        {label}
      </div>
      <div className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{value}</div>
    </div>
  );
}

function kindLabel(k: string): string {
  switch (k) {
    case "add_work_day": return "Extra day";
    case "absence": return "Absence";
    case "override_hours": return "Custom hours";
    case "override_breaks": return "Custom breaks";
    default: return k;
  }
}

function formatDate(s: string): string {
  const d = new Date(s + "T00:00:00");
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function AdminProfileSection({ tech }: { tech: ReturnType<typeof useTechnicians>["data"] extends Array<infer T> | undefined ? T : never }) {
  const qc = useQueryClient();
  const updateFn = useServerFn(adminUpdateTechnician);
  const setPinFn = useServerFn(setTechnicianPin);
  const [form, setForm] = useState({
    name: tech.name ?? "",
    employee_id: tech.employee_id ?? "",
    specialty: tech.specialty ?? "",
    hire_date: tech.hire_date ?? "",
    phone: tech.phone ?? "",
    email: tech.email ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [busyPin, setBusyPin] = useState(false);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await updateFn({
        data: {
          technicianId: tech.id,
          patch: {
            name: form.name.trim(),
            employee_id: form.employee_id.trim() || null,
            specialty: form.specialty === "electrician" || form.specialty === "mechanic" ? form.specialty : null,
            hire_date: form.hire_date || null,
            phone: form.phone.trim() || null,
            email: form.email.trim() || null,
          },
        },
      });
      setMsg({ kind: "ok", text: "Saved." });
      qc.invalidateQueries({ queryKey: ["technicians"] });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }

  async function regenPin() {
    setBusyPin(true);
    setPinMsg(null);
    try {
      const { pin } = await setPinFn({ data: { technicianId: tech.id } });
      setPinMsg(`New PIN: ${pin}`);
      qc.invalidateQueries({ queryKey: ["technicians"] });
    } catch (e) {
      setPinMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyPin(false);
    }
  }
  async function setManual() {
    const pin = window.prompt("Enter 6-digit PIN");
    if (!pin) return;
    if (!/^[0-9]{6}$/.test(pin)) {
      setPinMsg("PIN must be exactly 6 digits");
      return;
    }
    setBusyPin(true);
    try {
      await setPinFn({ data: { technicianId: tech.id, pin } });
      setPinMsg(`PIN set: ${pin}`);
    } catch (e) {
      setPinMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyPin(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        <IdCard className="size-4" /> Profile & account (admin)
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input label="Full name" icon={<IdCard className="size-3.5" />} value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v }))} />
        <Input label="Employee ID" icon={<IdCard className="size-3.5" />} value={form.employee_id} onChange={(v) => setForm((f) => ({ ...f, employee_id: v }))} />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold inline-flex items-center gap-1.5 text-muted-foreground uppercase tracking-wider">
            <Briefcase className="size-3.5" /> Specialty
          </span>
          <select
            value={form.specialty}
            onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
            className="bg-secondary border border-border rounded-md px-3 py-2"
          >
            <option value="">—</option>
            <option value="electrician">Electrician</option>
            <option value="mechanic">Mechanic</option>
          </select>
        </label>
        <Input type="date" label="Hire date" icon={<CalIcon className="size-3.5" />} value={form.hire_date} onChange={(v) => setForm((f) => ({ ...f, hire_date: v }))} />
        <Input label="Phone" icon={<Phone className="size-3.5" />} value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} />
        <Input label="Email" icon={<Mail className="size-3.5" />} value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} />
      </div>
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={saving} className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
          {saving ? "Saving…" : "Save profile"}
        </button>
        {msg && <span className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>{msg.text}</span>}
      </div>

      <div className="border-t border-border pt-4 flex flex-wrap items-center gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <KeyRound className="size-4" /> Login PIN
        </h3>
        <button onClick={regenPin} disabled={busyPin} className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1.5 font-semibold disabled:opacity-50">
          {tech.auth_user_id ? "Regenerate PIN" : "Create account & PIN"}
        </button>
        <button onClick={setManual} disabled={busyPin} className="text-xs rounded-md border border-border px-3 py-1.5 hover:bg-accent disabled:opacity-50">
          Set manually
        </button>
        {pinMsg && <span className="text-sm font-mono">{pinMsg}</span>}
      </div>
    </section>
  );
}

function Input({
  label,
  value,
  onChange,
  icon,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  icon?: React.ReactNode;
  type?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold inline-flex items-center gap-1.5 text-muted-foreground uppercase tracking-wider">
        {icon} {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-secondary border border-border rounded-md px-3 py-2"
      />
    </label>
  );
}

function AdminLicensesSection({ technicianId }: { technicianId: string }) {
  const qc = useQueryClient();
  const { data: types } = useQuery({
    queryKey: ["license-types-active"],
    queryFn: () => fetchLicenseTypes(true),
  });
  const { data: licenses } = useQuery({
    queryKey: ["technician-licenses", technicianId],
    queryFn: () => fetchTechnicianLicenses(technicianId),
  });
  const byType = useMemo(() => {
    const m = new Map<string, NonNullable<typeof licenses>[number]>();
    (licenses ?? []).forEach((l) => m.set(l.license_type_id, l));
    return m;
  }, [licenses]);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["technician-licenses", technicianId] });
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        <FileText className="size-4" /> Licenses (admin)
      </h2>
      {!types || types.length === 0 ? (
        <p className="text-sm text-muted-foreground italic">
          No license types configured. Add some in Settings → License types.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {types.map((t) => (
            <LicenseCard
              key={t.id}
              type={t}
              record={byType.get(t.id) ?? null}
              technicianId={technicianId}
              onChanged={refresh}
            />
          ))}
        </div>
      )}
    </section>
  );
}
