import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Lock, Mail, Phone, Briefcase, Calendar as CalIcon, IdCard, Camera,
  Clock, Coffee, Wrench, AlertCircle, CheckCircle2, History as HistoryIcon,
  User as UserIcon, CalendarDays, Filter, BarChart3, Zap, Timer, Trophy, TrendingUp, Users,
  Bell, Settings as SettingsIcon, LogOut, LayoutGrid,
} from "lucide-react";
import { z } from "zod";
import { KioskGrid } from "@/components/kiosk/KioskGrid";

import type { Machine } from "@/lib/andon";
import type { PushStatus } from "@/lib/push-browser";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useMyRole } from "@/hooks/use-auth";
import { fetchTechnicians, updateTechnician, type Technician } from "@/lib/technicians";
import {
  fetchLicenseTypes,
  fetchTechnicianLicenses,
  uploadTechnicianFile,
  signedUrlFor,
  type TechnicianLicense,
} from "@/lib/licenses";
import { LicenseCard } from "@/components/licenses/LicenseCard";
import {
  DAY_KEYS, DAY_SHORT, formatHm, toDateKey,
  computeStatusWithExceptions, findException,
  type TechnicianException, type ExceptionBreak,
} from "@/lib/technicians";
import {
  useTechnicianBreaks, useTechnicianExceptions, useExceptionBreaks,
} from "@/hooks/use-technicians";
import { useMachines } from "@/hooks/use-machines";
import {
  fetchRepairHistoryRange, formatDuration, PROBLEM_TYPES,
  type RepairRecord,
} from "@/lib/andon";
import { Link } from "@tanstack/react-router";
import { MyWorkOrders, useMyWorkOrders } from "@/components/wo/MyWorkOrders";
import { KariosLogo } from "@/components/brand/KariosLogo";
import { currentOrg } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
import { MyLanguagePicker } from "@/components/shell/LanguagePicker";
export const Route = createFileRoute("/me")({
  head: () => ({ meta: [{ title: tx("My profile — Karios") }] }),
  validateSearch: (s) => z.object({ tab: z.string().optional() }).parse(s),
  component: MyProfilePage,
});

type Tab = "card" | "board" | "work-orders" | "schedule" | "history" | "report" | "profile" | "licenses" | "settings";


function MyProfilePage() {
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  const technicianId = role?.technicianId ?? null;

  const { data: technicians } = useQuery({
    queryKey: ["me-technicians", technicianId],
    queryFn: fetchTechnicians,
    enabled: !!technicianId,
  });
  const me = useMemo(
    () => (technicians ?? []).find((t) => t.id === technicianId) ?? null,
    [technicians, technicianId],
  );
  const search = useSearch({ from: "/me" });
  const initialTab = ((): Tab => {
    const t = search.tab;
    const valid: Tab[] = ["card","board","work-orders","schedule","history","report","profile","licenses","settings"];
    return (valid as string[]).includes(t ?? "") ? (t as Tab) : "card";
  })();
  const [tab, setTab] = useState<Tab>(initialTab);
  useEffect(() => {
    const t = search.tab;
    const valid: Tab[] = ["card","board","work-orders","schedule","history","report","profile","licenses","settings"];
    if (t && (valid as string[]).includes(t)) setTab(t as Tab);
  }, [search.tab]);


  if (!technicianId) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground p-8">{tx("Loading…")}</div>;
  }
  if (!me) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground p-8">{tx("Loading profile…")}</div>;
  }

  return (
    <div className="min-h-screen pb-24 sm:pb-8">
      <header className="sticky top-0 z-30 bg-bar text-bar-foreground">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <KariosLogo tone="light" className="size-8 shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold text-white">{me.name}</div>
            <div className="truncate text-[11px] text-bar-muted">
              {currentOrg()?.name ?? tx("Karios")} · {me.shift_start.slice(0, 5)}–{me.shift_end.slice(0, 5)}
            </div>
          </div>
          <div
            className="ml-auto grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white ring-2 ring-white/20"
            style={{ backgroundColor: me.color }}
          >
            {me.initials}
          </div>
        </div>
      </header>
      <div className="p-3 sm:p-6 max-w-5xl mx-auto flex flex-col gap-4 sm:gap-5">
        <AssignedSection me={me} />
        {tab === "card" && <WorkOrdersTeaser onOpen={() => setTab("work-orders")} />}

        {/* Desktop / tablet tabs */}
        <div className="hidden sm:flex rounded-lg bg-secondary p-1 text-sm font-semibold w-fit max-w-full overflow-x-auto">
          <TabBtn active={tab === "card"} onClick={() => setTab("card")} icon={<UserIcon className="size-4" />} label={tx("My card")} />
          <TabBtn active={tab === "board"} onClick={() => setTab("board")} icon={<LayoutGrid className="size-4" />} label={tx("Board")} />
          <TabBtn active={tab === "work-orders"} onClick={() => setTab("work-orders")} icon={<Wrench className="size-4" />} label={tx("Work orders")} />
          <TabBtn active={tab === "schedule"} onClick={() => setTab("schedule")} icon={<CalendarDays className="size-4" />} label={tx("Schedule")} />
          <TabBtn active={tab === "history"} onClick={() => setTab("history")} icon={<HistoryIcon className="size-4" />} label={tx("History")} />
          <TabBtn active={tab === "report"} onClick={() => setTab("report")} icon={<BarChart3 className="size-4" />} label={tx("My report")} />
          <TabBtn active={tab === "profile"} onClick={() => setTab("profile")} icon={<IdCard className="size-4" />} label={tx("Profile")} />
          <TabBtn active={tab === "licenses"} onClick={() => setTab("licenses")} icon={<Briefcase className="size-4" />} label={tx("Licenses")} />
          <TabBtn active={tab === "settings"} onClick={() => setTab("settings")} icon={<SettingsIcon className="size-4" />} label={tx("Settings")} />
        </div>

        {tab === "card" && <CardTab me={me} />}
        {tab === "board" && <BoardTab />}
        {tab === "work-orders" && <MyWorkOrders />}
        {tab === "schedule" && <ScheduleTab me={me} />}
        {tab === "history" && <HistoryTab me={me} />}
        {tab === "report" && <ReportTab me={me} />}
        {tab === "profile" && <ProfileTab me={me} />}
        {tab === "licenses" && <LicensesTab me={me} />}
        {tab === "settings" && <SettingsTab onNavigate={setTab} />}
      </div>

      {/* Mobile bottom navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="grid grid-cols-6 max-w-md mx-auto">
          <BottomBtn active={tab === "card"} onClick={() => setTab("card")} icon={<UserIcon className="size-5" />} label={tx("Home")} />
          <BottomBtn active={tab === "board"} onClick={() => setTab("board")} icon={<LayoutGrid className="size-5" />} label={tx("Board")} />
          <BottomBtn active={tab === "work-orders"} onClick={() => setTab("work-orders")} icon={<Wrench className="size-5" />} label={tx("Work orders")} />
          <BottomBtn active={tab === "schedule"} onClick={() => setTab("schedule")} icon={<CalendarDays className="size-5" />} label={tx("Schedule")} />
          <BottomBtn active={tab === "history"} onClick={() => setTab("history")} icon={<HistoryIcon className="size-5" />} label={tx("History")} />
          <BottomBtn active={tab === "settings"} onClick={() => setTab("settings")} icon={<SettingsIcon className="size-5" />} label={tx("More")} />
        </div>
      </nav>
    </div>
  );
}

function BoardTab() {
  return (
    <section className="flex flex-col gap-3">
      <div className="rounded-lg border-2 border-dashed border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground inline-flex items-center gap-2">
        <Lock className="size-3.5" />{" "}{tx("Read-only view of every machine.")}
      </div>
      <KioskGrid />
    </section>
  );
}


function BottomBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition ${
        active ? "text-primary" : "text-muted-foreground"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function SettingsTab({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <Bell className="size-4" />{" "}{tx("Notifications")}
        </h2>
        <NotificationToggle />
      </section>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <MyLanguagePicker />
      </section>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <UserIcon className="size-4" />{" "}{tx("Account")}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <SettingsRow onClick={() => onNavigate("profile")} label={tx("Profile details")} icon={<IdCard className="size-4" />} hint={tx("Phone, photo, password")} />
          <SettingsRow onClick={() => onNavigate("licenses")} label={tx("Licenses")} icon={<Briefcase className="size-4" />} hint={tx("Certifications & permits")} />
          <SettingsRow onClick={() => onNavigate("report")} label={tx("My report")} icon={<BarChart3 className="size-4" />} hint={tx("My interventions and response times")} />
        </div>
        <button
          onClick={async () => {
            await supabase.auth.signOut();
            window.location.replace("/auth");
          }}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 text-destructive px-4 py-3 text-sm font-bold hover:bg-destructive/10"
        >
          <LogOut className="size-4" />{" "}{tx("Sign out")}
        </button>
      </section>
    </div>
  );
}

function SettingsRow({ onClick, label, icon, hint }: { onClick: () => void; label: string; icon: React.ReactNode; hint: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-2.5 hover:bg-accent transition text-left"
    >
      <div className="text-muted-foreground">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{label}</div>
        <div className="text-xs text-muted-foreground truncate">{hint}</div>
      </div>
    </button>
  );
}

function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-md transition whitespace-nowrap ${
        active ? "bg-background shadow" : "text-muted-foreground"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

// ---------- My card tab ----------

function CardTab({ me }: { me: Technician }) {
  const { data: machines } = useMachines();
  const { data: breaks } = useTechnicianBreaks();
  const { data: exceptionsAll } = useTechnicianExceptions();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const todayKey = toDateKey(now);
  const todayExceptions = useMemo(
    () => (exceptionsAll ?? []).filter((e) => e.date === todayKey && e.technician_id === me.id),
    [exceptionsAll, todayKey, me.id],
  );
  const todayExIds = useMemo(() => todayExceptions.map((e) => e.id), [todayExceptions]);
  const { data: todayExBreaks } = useExceptionBreaks(todayExIds);

  const myBreaks = useMemo(
    () => (breaks ?? []).filter((b) => b.technician_id === me.id),
    [breaks, me.id],
  );
  const ex = findException(todayExceptions, me.id, todayKey);
  const exBks: ExceptionBreak[] = (todayExBreaks ?? []).filter((b) => ex && b.exception_id === ex.id);

  const info = useMemo(
    () => computeStatusWithExceptions(me, myBreaks, ex, exBks, machines ?? [], now),
    [me, myBreaks, ex, exBks, machines, now],
  );

  const accent =
    info.status === "available" ? "border-status-running/60 bg-status-running/5"
    : info.status === "busy" ? "border-status-down bg-status-down/10"
    : info.status === "on_break" ? "border-amber-500/70 bg-amber-500/10"
    : "border-border bg-card";
  const stripe =
    info.status === "available" ? "bg-status-running"
    : info.status === "busy" ? "bg-status-down"
    : info.status === "on_break" ? "bg-amber-500"
    : "bg-muted-foreground";

  const statusLabel =
    info.status === "available" ? tx("Available")
    : info.status === "busy" ? tx("On repair")
    : info.status === "on_break" ? (info.activeBreak?.label ?? tx("On break"))
    : tx("Off shift");

  return (
    <section className={`relative rounded-xl border-2 overflow-hidden ${accent}`}>
      <div className={`absolute left-0 top-0 bottom-0 w-2 ${stripe}`} />
      {info.isException && (
        <div className="absolute top-0 right-0 left-2 h-1 bg-orange-500" title={tx("Exception today")} />
      )}
      <div className="pl-6 pr-4 py-5 sm:pl-8 sm:pr-6 sm:py-7 flex flex-col gap-5">
        <div className="flex items-start gap-4">
          <div
            className="size-16 sm:size-20 rounded-full flex items-center justify-center text-white font-black text-2xl shrink-0"
            style={{ backgroundColor: me.color }}
          >
            {me.initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black">{me.name}</h2>
              {info.isException && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-bold px-1.5 py-0.5 uppercase tracking-wider">
                  <AlertCircle className="size-3" />{" "}{tx("Exception today")}
                </span>
              )}
            </div>
            <div className="text-sm text-muted-foreground">
              {formatHm(me.shift_start)} → {formatHm(me.shift_end)}
              {me.specialty && <> · {me.specialty === "electrician" ? tx("Electrician") : tx("Mechanic")}</>}
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-background/60 px-4 py-3 flex flex-col gap-2">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{tx("Right now")}</div>
          <div className={`text-2xl sm:text-3xl font-black ${
            info.status === "available" ? "text-status-running"
            : info.status === "busy" ? "text-status-down"
            : info.status === "on_break" ? "text-amber-600 dark:text-amber-400"
            : "text-muted-foreground"
          }`}>
            {statusLabel}
          </div>
          {info.status === "busy" && info.machines.length > 0 && (
            <div className="text-sm space-y-1">
              {info.machines.map((m) => (
                <Link key={m.id} to="/machine/$id" params={{ id: Number(m.id) }} className="block font-semibold hover:underline">
                  {m.name} <span className="text-muted-foreground font-normal">{tx("· {0} min", [m.sinceMinutes])}</span>
                </Link>
              ))}
            </div>
          )}
          {info.status === "on_break" && info.activeBreak && (
            <div className="text-sm text-muted-foreground">
              {tx("Ends at")}{" "}<span className="font-semibold tabular-nums">{formatHm(info.activeBreak.end_time)}</span>
            </div>
          )}
          {info.status === "off_shift" && info.nextShiftLabel && info.nextShiftLabel !== "—" && (
            <div className="text-sm text-muted-foreground">{tx("Next shift ·")}{" "}<span className="font-semibold">{info.nextShiftLabel}</span></div>
          )}
        </div>
      </div>
    </section>
  );
}

// ---------- Schedule tab (read-only) ----------

function ScheduleTab({ me }: { me: Technician }) {
  const { data: breaks } = useTechnicianBreaks();
  const { data: exceptionsAll } = useTechnicianExceptions();
  const myBreaks = useMemo(
    () => (breaks ?? []).filter((b) => b.technician_id === me.id)
      .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [breaks, me.id],
  );
  const todayKey = toDateKey(new Date());
  const upcoming = useMemo(
    () => (exceptionsAll ?? [])
      .filter((e) => e.technician_id === me.id && e.date >= todayKey)
      .sort((a, b) => a.date.localeCompare(b.date)),
    [exceptionsAll, me.id, todayKey],
  );
  const upcomingIds = useMemo(() => upcoming.map((e) => e.id), [upcoming]);
  const { data: upBreaks } = useExceptionBreaks(upcomingIds);
  const exBksMap = useMemo(() => {
    const m = new Map<string, ExceptionBreak[]>();
    (upBreaks ?? []).forEach((b) => {
      const arr = m.get(b.exception_id) ?? [];
      arr.push(b);
      m.set(b.exception_id, arr);
    });
    return m;
  }, [upBreaks]);

  const workingDays = DAY_KEYS.map((k, i) => (me[k] ? DAY_SHORT[i] : null)).filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border-2 border-dashed border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground inline-flex items-center gap-2">
        <Lock className="size-3.5" />{" "}{tx("Your schedule is read-only. Ask your administrator to request changes.")}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Clock className="size-4" />{" "}{tx("Shift")}
          </h2>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black tabular-nums">{formatHm(me.shift_start)}</span>
            <span className="text-muted-foreground">→</span>
            <span className="text-3xl font-black tabular-nums">{formatHm(me.shift_end)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DAY_SHORT.map((d, i) => {
              const works = me[DAY_KEYS[i]];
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
            {tx("Works {0} day", [workingDays.length])}{workingDays.length !== 1 ? "s" : ""}{" "}{tx("per week.")}
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Coffee className="size-4" />{" "}{tx("Recurring breaks")}
          </h2>
          {myBreaks.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">{tx("No breaks scheduled.")}</p>
          ) : (
            <ul className="space-y-2">
              {myBreaks.map((b) => (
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

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <CalIcon className="size-4" />{" "}{tx("Upcoming exceptions")}
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">{tx("No upcoming exceptions.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {upcoming.slice(0, 20).map((e) => {
              const exBks = exBksMap.get(e.id) ?? [];
              return (
                <li key={e.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-bold tabular-nums">{formatDateLong(e.date)}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 px-2 py-0.5 uppercase tracking-wider">
                    <AlertCircle className="size-3" /> {kindLabel(e.kind)}
                  </span>
                  {(e.shift_start || e.shift_end) && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatHm(e.shift_start ?? me.shift_start)} → {formatHm(e.shift_end ?? me.shift_end)}
                    </span>
                  )}
                  {exBks.length > 0 && (
                    <span className="text-xs text-muted-foreground">{tx("· {0} break", [exBks.length])}{exBks.length > 1 ? "s" : ""}</span>
                  )}
                  {e.reason && <span className="text-xs text-muted-foreground">— {e.reason}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function kindLabel(k: string): string {
  switch (k) {
    case "add_work_day": return tx("Extra day");
    case "absence": return tx("Absence");
    case "override_hours": return tx("Custom hours");
    case "override_breaks": return tx("Custom breaks");
    default: return k;
  }
}

function formatDateLong(s: string): string {
  const d = new Date(s + "T00:00:00");
  return d.toLocaleDateString(appLocale(), { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

// ---------- History tab ----------

type RangeKey = "7d" | "30d" | "90d" | "365d" | "all";
const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "7d", label: tx("7 days"), days: 7 },
  { key: "30d", label: tx("30 days"), days: 30 },
  { key: "90d", label: tx("90 days"), days: 90 },
  { key: "365d", label: tx("1 year"), days: 365 },
  { key: "all", label: tx("All"), days: 3650 },
];

function HistoryTab({ me }: { me: Technician }) {
  const { data: machines } = useMachines();
  const { data: technicians } = useQuery({
    queryKey: ["me-techs-all"],
    queryFn: fetchTechnicians,
    staleTime: 60_000,
  });
  const [range, setRange] = useState<RangeKey>("30d");
  const [machineFilter, setMachineFilter] = useState<string>("all");
  const [problemFilter, setProblemFilter] = useState<string>("all");
  const [techFilter, setTechFilter] = useState<string>("all"); // "all" | "mine" | tech name
  const [search, setSearch] = useState("");

  const days = RANGES.find((r) => r.key === range)!.days;
  const { from, to } = useMemo(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const f = new Date(t); f.setDate(f.getDate() - (days - 1));
    return { from: f, to: t };
  }, [days]);

  const historyQuery = useQuery({
    queryKey: ["me-history-all", days],
    queryFn: () => fetchRepairHistoryRange(from, to),
    staleTime: 60_000,
  });
  const all: RepairRecord[] = historyQuery.data ?? [];

  const machineNameById = useMemo(() => {
    const m = new Map<number, string>();
    (machines ?? []).forEach((x) => m.set(x.id, x.name));
    return m;
  }, [machines]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (machineFilter !== "all" && String(r.machine_id) !== machineFilter) return false;
      if (problemFilter !== "all" && (r.problem_type ?? "") !== problemFilter) return false;
      if (techFilter === "mine") {
        if (!r.technician_names.includes(me.name)) return false;
      } else if (techFilter !== "all") {
        if (!r.technician_names.includes(techFilter)) return false;
      }
      if (q) {
        const hay = `${r.repair_description ?? ""} ${r.machine_area ?? ""} ${r.closure_notes ?? ""} ${machineNameById.get(r.machine_id) ?? ""} ${r.technician_names.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [all, machineFilter, problemFilter, techFilter, search, machineNameById, me.name]);

  const stats = useMemo(() => {
    const count = filtered.length;
    const totalMin = filtered.reduce((s: number, r: RepairRecord) => s + (r.total_downtime_minutes || 0), 0);
    const avgMin = count > 0 ? Math.round(totalMin / count) : 0;
    const uniqueMachines = new Set(filtered.map((r: RepairRecord) => r.machine_id)).size;
    return { count, totalMin, avgMin, uniqueMachines };
  }, [filtered]);

  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <Wrench className="size-4" />{" "}{tx("Machine intervention history")}
        </h2>
        <div className="inline-flex rounded-md bg-secondary p-1 flex-wrap">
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

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1">
            <Filter className="size-3" />{" "}{tx("Machine")}
          </span>
          <select
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
            className="bg-secondary border border-border rounded-md px-2 py-1.5 text-sm"
          >
            <option value="all">{tx("All machines")}</option>
            {(machines ?? []).map((m) => (
              <option key={m.id} value={String(m.id)}>#{m.id} · {m.name}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1">
            <Filter className="size-3" />{" "}{tx("Problem type")}
          </span>
          <select
            value={problemFilter}
            onChange={(e) => setProblemFilter(e.target.value)}
            className="bg-secondary border border-border rounded-md px-2 py-1.5 text-sm"
          >
            <option value="all">{tx("All problems")}</option>
            {PROBLEM_TYPES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1">
            <Users className="size-3" />{" "}{tx("Technician")}
          </span>
          <select
            value={techFilter}
            onChange={(e) => setTechFilter(e.target.value)}
            className="bg-secondary border border-border rounded-md px-2 py-1.5 text-sm"
          >
            <option value="all">{tx("All technicians")}</option>
            <option value="mine">{tx("Only me")}</option>
            {(technicians ?? []).filter((t) => t.id !== me.id).map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{tx("Search")}</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tx("Description, area, notes…")}
            className="bg-secondary border border-border rounded-md px-2 py-1.5 text-sm"
          />
        </label>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <Kpi label={tx("Interventions")} value={String(stats.count)} icon={<CheckCircle2 className="size-4" />} />
        <Kpi label={tx("Total downtime")} value={stats.totalMin > 0 ? formatDuration(stats.totalMin) : "—"} icon={<Clock className="size-4" />} />
        <Kpi label={tx("Avg / repair")} value={stats.avgMin > 0 ? formatDuration(stats.avgMin) : "—"} icon={<Wrench className="size-4" />} />
        <Kpi label={tx("Machines")} value={String(stats.uniqueMachines)} icon={<CalendarDays className="size-4" />} />
      </div>

      {historyQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">{tx("Loading history…")}</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground italic">
          {all.length === 0 ? tx("No interventions in this range.") : tx("No interventions match the filters.")}
        </p>
      ) : (
        <HistoryTable rows={filtered} machineNameById={machineNameById} me={me} />
      )}
    </section>
  );
}

function HistoryTable({ rows, machineNameById, me }: { rows: RepairRecord[]; machineNameById: Map<number, string>; me: Technician }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
            <th className="py-2 pr-3">{tx("Closed")}</th>
            <th className="py-2 pr-3">{tx("Machine")}</th>
            <th className="py-2 pr-3">{tx("Area")}</th>
            <th className="py-2 pr-3">{tx("Problem")}</th>
            <th className="py-2 pr-3">{tx("Technicians")}</th>
            <th className="py-2 pr-3">{tx("Description")}</th>
            <th className="py-2 pr-3 text-right">{tx("Downtime")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.slice(0, 100).map((r) => (
            <tr key={r.id} className="hover:bg-secondary/40">
              <td className="py-2 pr-3 tabular-nums whitespace-nowrap">{formatDateTime(r.closed_at)}</td>
              <td className="py-2 pr-3">
                <Link to="/machine/$id" params={{ id: Number(r.machine_id) }} className="font-semibold text-primary hover:underline">
                  {machineNameById.get(r.machine_id) ?? `#${r.machine_id}`}
                </Link>
              </td>
              <td className="py-2 pr-3 text-muted-foreground">{r.machine_area ?? "—"}</td>
              <td className="py-2 pr-3">{r.problem_type ?? "—"}</td>
              <td className="py-2 pr-3">
                <div className="flex flex-wrap gap-1">
                  {r.technician_names.map((n) => (
                    <span
                      key={n}
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        n === me.name ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </td>
              <td className="py-2 pr-3 max-w-[28ch] truncate" title={r.repair_description}>
                {r.repair_description}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatDuration(r.total_downtime_minutes || 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 100 && (
        <p className="text-xs text-muted-foreground mt-2">{tx("Showing 100 of {0} interventions.", [rows.length])}</p>
      )}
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

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(appLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ---------- Report tab ----------

function ReportTab({ me }: { me: Technician }) {
  const { data: machines } = useMachines();
  const [range, setRange] = useState<RangeKey>("30d");

  const days = RANGES.find((r) => r.key === range)!.days;
  const { from, to } = useMemo(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const f = new Date(t); f.setDate(f.getDate() - (days - 1));
    return { from: f, to: t };
  }, [days]);

  const allQuery = useQuery({
    queryKey: ["me-report-all", days],
    queryFn: () => fetchRepairHistoryRange(from, to),
    staleTime: 60_000,
  });
  const allRows: RepairRecord[] = allQuery.data ?? [];
  const mine = useMemo(
    () => allRows.filter((r) => r.technician_names.includes(me.name)),
    [allRows, me.name],
  );

  const machineNameById = useMemo(() => {
    const m = new Map<number, string>();
    (machines ?? []).forEach((x) => m.set(x.id, x.name));
    return m;
  }, [machines]);

  const stats = useMemo(() => {
    const count = mine.length;
    let totalDown = 0;
    let totalReact = 0;
    let reactCount = 0;
    let totalRepair = 0;
    let repairCount = 0;
    let soloCount = 0;
    let fastest: RepairRecord | null = null;
    let slowest: RepairRecord | null = null;
    for (const r of mine) {
      totalDown += r.total_downtime_minutes || 0;
      const react = (new Date(r.acknowledged_at).getTime() - new Date(r.breakdown_at).getTime()) / 60000;
      if (Number.isFinite(react) && react >= 0) { totalReact += react; reactCount++; }
      const repair = (new Date(r.closed_at).getTime() - new Date(r.acknowledged_at).getTime()) / 60000;
      if (Number.isFinite(repair) && repair >= 0) {
        totalRepair += repair; repairCount++;
        if (!fastest || repair < ((new Date(fastest.closed_at).getTime() - new Date(fastest.acknowledged_at).getTime()) / 60000)) fastest = r;
        if (!slowest || repair > ((new Date(slowest.closed_at).getTime() - new Date(slowest.acknowledged_at).getTime()) / 60000)) slowest = r;
      }
      if (r.technician_names.length === 1) soloCount++;
    }
    return {
      count,
      totalDown,
      avgReact: reactCount > 0 ? Math.round(totalReact / reactCount) : 0,
      avgRepair: repairCount > 0 ? Math.round(totalRepair / repairCount) : 0,
      soloPct: count > 0 ? Math.round((soloCount / count) * 100) : 0,
      sharePct: allRows.length > 0 ? Math.round((count / allRows.length) * 100) : 0,
      fastest,
      slowest,
    };
  }, [mine, allRows.length]);

  const byProblem = useMemo(() => groupCount(mine, (r) => r.problem_type ?? "Unspecified"), [mine]);
  const byMachine = useMemo(
    () => groupCount(mine, (r) => machineNameById.get(r.machine_id) ?? `#${r.machine_id}`),
    [mine, machineNameById],
  );
  const byDay = useMemo(() => groupCountByDay(mine, days), [mine, days]);

  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <BarChart3 className="size-4" />{" "}{tx("My performance report")}
        </h2>
        <div className="inline-flex rounded-md bg-secondary p-1 flex-wrap">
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

      {allQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">{tx("Loading…")}</p>
      ) : stats.count === 0 ? (
        <p className="text-sm text-muted-foreground italic">{tx("No interventions for you in this range.")}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
            <Kpi label={tx("Interventions")} value={String(stats.count)} icon={<CheckCircle2 className="size-4" />} />
            <Kpi label={tx("Avg reactivity")} value={stats.avgReact > 0 ? formatDuration(stats.avgReact) : "—"} icon={<Zap className="size-4" />} />
            <Kpi label={tx("Avg repair")} value={stats.avgRepair > 0 ? formatDuration(stats.avgRepair) : "—"} icon={<Timer className="size-4" />} />
            <Kpi label={tx("Downtime owned")} value={stats.totalDown > 0 ? formatDuration(stats.totalDown) : "—"} icon={<Clock className="size-4" />} />
            <Kpi label={tx("Share of team")} value={`${stats.sharePct}%`} icon={<TrendingUp className="size-4" />} />
            <Kpi label={tx("Solo repairs")} value={`${stats.soloPct}%`} icon={<UserIcon className="size-4" />} />
          </div>

          {/* Trend by day */}
          <div className="rounded-lg border border-border bg-background/50 p-3">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 inline-flex items-center gap-1.5">
              <TrendingUp className="size-4" />{" "}{tx("Interventions per day")}
            </div>
            <SparkBars data={byDay} />
          </div>

          {/* Drilldowns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BreakdownList title={tx("By problem type")} icon={<AlertCircle className="size-4" />} items={byProblem} total={stats.count} />
            <BreakdownList title={tx("By machine")} icon={<Wrench className="size-4" />} items={byMachine} total={stats.count} />
          </div>

          {/* Best/worst */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <RecordCard
              title={tx("Fastest repair")}
              icon={<Trophy className="size-4 text-status-running" />}
              record={stats.fastest}
              machineNameById={machineNameById}
              kind="fast"
            />
            <RecordCard
              title={tx("Longest repair")}
              icon={<Timer className="size-4 text-status-down" />}
              record={stats.slowest}
              machineNameById={machineNameById}
              kind="slow"
            />
          </div>
        </>
      )}
    </section>
  );
}

function groupCount(rows: RepairRecord[], keyOf: (r: RepairRecord) => string): { key: string; count: number; minutes: number }[] {
  const m = new Map<string, { count: number; minutes: number }>();
  for (const r of rows) {
    const k = keyOf(r);
    const cur = m.get(k) ?? { count: 0, minutes: 0 };
    cur.count++;
    cur.minutes += r.total_downtime_minutes || 0;
    m.set(k, cur);
  }
  return Array.from(m.entries())
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => b.count - a.count);
}

function groupCountByDay(rows: RepairRecord[], days: number): { key: string; count: number }[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cap = Math.min(days, 30); // limit bars for readability
  const buckets: { key: string; count: number; ts: number }[] = [];
  for (let i = cap - 1; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    buckets.push({ key: d.toLocaleDateString(appLocale(), { month: "short", day: "numeric" }), count: 0, ts: d.getTime() });
  }
  for (const r of rows) {
    const d = new Date(r.closed_at); d.setHours(0, 0, 0, 0);
    const b = buckets.find((x) => x.ts === d.getTime());
    if (b) b.count++;
  }
  return buckets.map(({ key, count }) => ({ key, count }));
}

function SparkBars({ data }: { data: { key: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex items-end gap-0.5 h-24">
      {data.map((d) => (
        <div key={d.key} className="flex-1 flex flex-col items-center gap-1 group min-w-0">
          <div className="w-full bg-primary/20 hover:bg-primary/40 rounded-t transition" style={{ height: `${(d.count / max) * 100}%` }}>
            <div className="w-full bg-primary rounded-t" style={{ height: d.count > 0 ? "100%" : 0 }} />
          </div>
          <div className="text-[9px] text-muted-foreground truncate w-full text-center" title={`${d.key} · ${d.count}`}>
            {d.count > 0 ? d.count : ""}
          </div>
        </div>
      ))}
    </div>
  );
}

function BreakdownList({
  title, icon, items, total,
}: { title: string; icon: React.ReactNode; items: { key: string; count: number; minutes: number }[]; total: number }) {
  const top = items.slice(0, 8);
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="rounded-lg border border-border bg-background/50 p-3">
      <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 inline-flex items-center gap-1.5">
        {icon} {title}
      </div>
      {top.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">{tx("No data.")}</p>
      ) : (
        <ul className="space-y-1.5">
          {top.map((it) => (
            <li key={it.key} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold truncate">{it.key}</span>
                <span className="tabular-nums text-muted-foreground shrink-0">
                  {it.count} · {formatDuration(it.minutes)} · {Math.round((it.count / total) * 100)}%
                </span>
              </div>
              <div className="h-1.5 rounded bg-secondary mt-1 overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${(it.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RecordCard({
  title, icon, record, machineNameById, kind,
}: {
  title: string; icon: React.ReactNode; record: RepairRecord | null;
  machineNameById: Map<number, string>; kind: "fast" | "slow";
}) {
  if (!record) {
    return (
      <div className="rounded-lg border border-border bg-background/50 p-3">
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 inline-flex items-center gap-1.5">
          {icon} {title}
        </div>
        <p className="text-xs text-muted-foreground italic">{tx("No data.")}</p>
      </div>
    );
  }
  const repairMin = Math.round(
    (new Date(record.closed_at).getTime() - new Date(record.acknowledged_at).getTime()) / 60000,
  );
  return (
    <div className={`rounded-lg border p-3 ${kind === "fast" ? "border-status-running/40 bg-status-running/5" : "border-status-down/40 bg-status-down/5"}`}>
      <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 inline-flex items-center gap-1.5">
        {icon} {title}
      </div>
      <div className="text-2xl font-black tabular-nums">{formatDuration(repairMin)}</div>
      <Link
        to="/machine/$id"
        params={{ id: Number(record.machine_id) }}
        className="text-sm font-semibold text-primary hover:underline"
      >
        {machineNameById.get(record.machine_id) ?? `#${record.machine_id}`}
      </Link>
      <div className="text-xs text-muted-foreground mt-1">
        {formatDateTime(record.closed_at)} · {record.problem_type ?? "—"}
      </div>
      {record.repair_description && (
        <div className="text-xs mt-1 line-clamp-2" title={record.repair_description}>
          {record.repair_description}
        </div>
      )}
    </div>
  );
}

// ---------- Profile tab (existing) ----------

function ProfileTab({ me }: { me: Technician }) {
  const qc = useQueryClient();
  const [phone, setPhone] = useState(me.phone ?? "");
  const [email, setEmail] = useState(me.email ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setPhone(me.phone ?? "");
    setEmail(me.email ?? "");
  }, [me]);

  useEffect(() => {
    let alive = true;
    if (me.photo_url) {
      signedUrlFor(me.photo_url).then((u) => alive && setAvatarUrl(u));
    } else {
      setAvatarUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [me.photo_url]);

  async function onSave() {
    setSaving(true);
    setMsg(null);
    try {
      await updateTechnician(me.id, { phone: phone.trim() || null, email: email.trim() || null } as never);
      setMsg({ kind: "ok", text: tx("Profile updated.") });
      qc.invalidateQueries({ queryKey: ["me-technicians"] });
      qc.invalidateQueries({ queryKey: ["technicians"] });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? tx(e.message) : String(e) });
    } finally {
      setSaving(false);
    }
  }

  async function onAvatar(file: File) {
    setUploading(true);
    setMsg(null);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = await uploadTechnicianFile(me.id, `avatar.${ext}`, file);
      await updateTechnician(me.id, { photo_url: path } as never);
      qc.invalidateQueries({ queryKey: ["me-technicians"] });
      qc.invalidateQueries({ queryKey: ["technicians"] });
      setMsg({ kind: "ok", text: tx("Photo updated.") });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? tx(e.message) : String(e) });
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <div
          className="size-20 rounded-full flex items-center justify-center text-white font-black text-2xl overflow-hidden shrink-0"
          style={{ backgroundColor: me.color }}
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt={me.name} className="size-full object-cover" />
          ) : (
            me.initials
          )}
        </div>
        <label className="text-xs rounded-md border border-border px-3 py-2 hover:bg-accent cursor-pointer inline-flex items-center gap-2">
          <Camera className="size-4" />
          {uploading ? tx("Uploading…") : avatarUrl ? tx("Change photo") : tx("Add photo")}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onAvatar(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <LockedField icon={<IdCard className="size-4" />} label={tx("Full name")} value={me.name} />
        <LockedField
          icon={<IdCard className="size-4" />}
          label={tx("Employee ID")}
          value={me.employee_id ?? "—"}
        />
        <LockedField
          icon={<Briefcase className="size-4" />}
          label={tx("Specialty")}
          value={me.specialty ? (me.specialty === "electrician" ? "Electrician" : "Mechanic") : "—"}
        />
        <LockedField
          icon={<CalIcon className="size-4" />}
          label={tx("Hire date")}
          value={me.hire_date ?? "—"}
        />

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold inline-flex items-center gap-1.5 text-muted-foreground uppercase tracking-wider">
            <Phone className="size-3.5" />{" "}{tx("Phone")}
          </span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="bg-secondary border border-border rounded-md px-3 py-2"
            placeholder="+1 555 123 4567"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold inline-flex items-center gap-1.5 text-muted-foreground uppercase tracking-wider">
            <Mail className="size-3.5" />{" "}{tx("Email")}
          </span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bg-secondary border border-border rounded-md px-3 py-2"
            placeholder={tx("you@example.com")}
          />
        </label>
      </div>

      <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
        <Lock className="size-3" />
        {tx("Name, employee ID, specialty and hire date can only be changed by your administrator.")}
      </p>

      <div className="flex items-center gap-3">
        <button
          onClick={onSave}
          disabled={saving}
          className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-50"
        >
          {saving ? tx("Saving…") : tx("Save changes")}
        </button>
        {msg && (
          <span className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>
            {msg.text}
          </span>
        )}
      </div>
    </section>
  );
}

function LockedField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold inline-flex items-center gap-1.5 text-muted-foreground uppercase tracking-wider">
        {icon} {label}
        <Lock className="size-3 ml-auto opacity-60" />
      </span>
      <div className="bg-muted border border-border rounded-md px-3 py-2 text-sm tabular-nums">
        {value}
      </div>
    </div>
  );
}

function LicensesTab({ me }: { me: Technician }) {
  const qc = useQueryClient();
  const { data: types } = useQuery({
    queryKey: ["license-types-active"],
    queryFn: () => fetchLicenseTypes(true),
  });
  const { data: licenses } = useQuery({
    queryKey: ["technician-licenses", me.id],
    queryFn: () => fetchTechnicianLicenses(me.id),
  });
  const byType = useMemo(() => {
    const m = new Map<string, TechnicianLicense>();
    (licenses ?? []).forEach((l) => m.set(l.license_type_id, l));
    return m;
  }, [licenses]);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["technician-licenses", me.id] });
  }

  if (!types) return <p className="text-sm text-muted-foreground">{tx("Loading licenses…")}</p>;
  if (types.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic border-2 border-border rounded-xl p-6">
        {tx("No license types configured yet. Ask your administrator to add some.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {types.map((t) => (
        <LicenseCard
          key={t.id}
          type={t}
          record={byType.get(t.id) ?? null}
          technicianId={me.id}
          onChanged={refresh}
        />
      ))}
    </div>
  );
}

// ---------- Assigned-to-me + push notifications ----------

function AssignedSection({ me }: { me: Technician }) {
  const { data: machines } = useMachines();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<number | null>(null);
  const myAssignments = useMemo(
    () =>
      (machines ?? []).filter(
        (m) => m.status === "down" && (m.assigned_technician_ids ?? []).includes(me.id),
      ),
    [machines, me.id],
  );

  if (myAssignments.length === 0) return null;

  async function ack(machineId: number, allAssigned: string[], techs: Technician[]) {
    if (busyId !== null) return;
    setBusyId(machineId);
    try {
      const names = allAssigned
        .map((id) => techs.find((t) => t.id === id)?.name)
        .filter(Boolean) as string[];
      const finalNames = names.length > 0 ? names : [me.name];
      const { acknowledgeBreakdown } = await import("@/lib/andon");
      await acknowledgeBreakdown(machineId, finalNames);
      toast.success(tx("Acknowledged · opening repair"));
      navigate({ to: "/machine/$id", params: { id: Number(machineId) } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("Failed to acknowledge"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AssignedRows me={me} machines={myAssignments} onAck={ack} busyId={busyId} />
  );
}

function AssignedRows({
  me,
  machines,
  onAck,
  busyId,
}: {
  me: Technician;
  machines: Machine[];
  onAck: (machineId: number, allAssigned: string[], techs: Technician[]) => void;
  busyId: number | null;
}) {
  const { data: techs } = useQuery({ queryKey: ["assigned-techs"], queryFn: fetchTechnicians });
  const techList = techs ?? [];
  return (
    <section className="rounded-xl border-2 border-status-down bg-status-down/10 p-4 space-y-3 animate-andon-pulse">
      <div className="flex items-center gap-2">
        <AlertCircle className="size-5 text-status-down" />
        <h2 className="text-lg font-black uppercase tracking-wider">{tx("Assigned to you")}</h2>
        <span className="ml-auto text-xs font-bold bg-status-down text-status-down-foreground rounded-full px-2 py-0.5">
          {machines.length}
        </span>
      </div>
      <div className="space-y-2">
        {machines.map((m) => {
          const coNames = (m.assigned_technician_ids ?? [])
            .filter((id) => id !== me.id)
            .map((id: string) => techList.find((t) => t.id === id)?.name)
            .filter(Boolean) as string[];
          return (
            <div key={m.id} className="rounded-lg bg-background/70 border border-border p-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="font-black text-lg">{m.name}</div>
                <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                  {m.reported_area && <span>📍 {m.reported_area}</span>}
                  {m.reported_symptom && <span>· {m.reported_symptom}</span>}
                </div>
                {coNames.length > 0 && (
                  <div className="text-xs text-muted-foreground mt-1">{tx("With:")}{" "}{coNames.join(", ")}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onAck(m.id, m.assigned_technician_ids ?? [], techList)}
                disabled={busyId === m.id}
                className="px-4 py-3 rounded-lg bg-status-repair text-status-repair-foreground font-black uppercase tracking-wider text-sm hover:opacity-90 active:scale-95 disabled:opacity-60"
              >
                {busyId === m.id ? tx("Opening…") : tx("Acknowledge & start")}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function NotificationToggle() {
  const [status, setStatusState] = useState<PushStatus | "loading">("loading");
  const [working, setWorking] = useState(false);
  const [deviceCount, setDeviceCount] = useState<number | null>(null);
  const [lastTest, setLastTest] = useState<string | null>(null);

  async function refreshAll() {
    const { getPushStatus } = await import("@/lib/push-browser");
    setStatusState(await getPushStatus());
    try {
      const { myPushDeviceCount } = await import("@/lib/push.functions");
      const { count } = await myPushDeviceCount();
      setDeviceCount(count);
    } catch (_) {
      setDeviceCount(null);
    }
  }

  useEffect(() => { void refreshAll(); }, []);

  async function enable() {
    if (working) return;
    setWorking(true);
    try {
      const { subscribeToPush } = await import("@/lib/push-browser");
      const res = await subscribeToPush();
      if (!res.ok) toast.error(res.error);
      else toast.success(tx("Notifications enabled"));
      await refreshAll();
    } finally {
      setWorking(false);
    }
  }

  async function disable() {
    if (working) return;
    setWorking(true);
    try {
      const { unsubscribeFromPush } = await import("@/lib/push-browser");
      await unsubscribeFromPush();
      toast.success(tx("Notifications disabled"));
      await refreshAll();
    } finally {
      setWorking(false);
    }
  }

  async function reset() {
    if (working) return;
    setWorking(true);
    try {
      const { resetPushSubscription } = await import("@/lib/push-browser");
      const res = await resetPushSubscription();
      if (!res.ok) toast.error(res.error);
      else toast.success(tx("Notifications re-registered for this device"));
      await refreshAll();
    } finally {
      setWorking(false);
    }
  }

  async function sendTest() {
    if (working) return;
    setWorking(true);
    try {
      const { sendTestPushToSelf } = await import("@/lib/push.functions");
      const res = await sendTestPushToSelf();
      if (!res.ok) {
        toast.error(tx("Test failed: {0}", ["error" in res ? res.error : "unknown"]));
      } else {
        const lines = res.results.map((r) => `${r.endpointHost}: ${r.status}${r.statusText ? ` ${r.statusText}` : ""}`);
        const summary = `Sent ${res.sent}/${res.total} · ${lines.join(" | ")}`;
        setLastTest(summary);
        if (res.failed === 0) toast.success(tx("Test push sent to {0} device(s). Close the app & wait ~5s.", [res.sent]));
        else toast.warning(tx("{0} delivered, {1} failed — see details below.", [res.sent, res.failed]));
      }
      await refreshAll();
    } finally {
      setWorking(false);
    }
  }

  const label =
    status === "loading" ? tx("Checking notifications…")
    : status === "subscribed" ? tx("Push notifications: ON{0}", [deviceCount != null ? tx(" · {0} device(s)", [deviceCount]) : ""])
    : status === "unsubscribed" ? tx("Push notifications: OFF")
    : status === "denied" ? tx("Notifications blocked in your browser")
    : status === "needs-install" ? tx("Install to home screen first (Share → Add to Home Screen) to enable push")
    : status === "preview-blocked" ? tx("Notifications work in the published app, not in the editor preview")
    : tx("Notifications not supported on this device");

  const tone =
    status === "subscribed" ? "border-status-running bg-status-running/10"
    : status === "denied" || status === "needs-install" || status === "preview-blocked" || status === "unsupported"
      ? "border-amber-500/50 bg-amber-500/10"
      : "border-border bg-card";

  return (
    <section className={`rounded-xl border-2 ${tone} px-4 py-3 flex flex-col gap-2`}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Bell className="size-4 shrink-0" />
          <div className="text-sm font-semibold">{label}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(status === "unsubscribed" || status === "denied") && (
            <button
              onClick={enable}
              disabled={working || status === "denied"}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-bold disabled:opacity-60"
            >
              {working ? tx("Working…") : tx("Enable")}
            </button>
          )}
          {status === "subscribed" && (
            <>
              <button
                onClick={sendTest}
                disabled={working}
                className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-bold disabled:opacity-60"
              >
                {working ? "…" : tx("Send test push")}
              </button>
              <button
                onClick={reset}
                disabled={working}
                className="px-3 py-1.5 rounded-md border border-border bg-background text-xs font-bold disabled:opacity-60"
                title={tx("Use this if you installed the app to home screen AFTER enabling notifications")}
              >
                {tx("Reset")}
              </button>
              <button
                onClick={disable}
                disabled={working}
                className="px-3 py-1.5 rounded-md bg-secondary text-secondary-foreground text-xs font-bold disabled:opacity-60"
              >
                {tx("Disable")}
              </button>
            </>
          )}
        </div>
      </div>
      {lastTest && (
        <div className="text-[11px] text-muted-foreground font-mono break-all border-t border-border/50 pt-2">
          {lastTest}
        </div>
      )}
      {status === "subscribed" && (
        <div className="text-[11px] text-muted-foreground">
          {tx("Tip: if pushes only arrive when the app is open, tap")}{" "}<b>{tx("Reset")}</b>{" "}{tx("from inside the installed app icon (not Safari/Chrome), then send a test.")}
        </div>
      )}
    </section>
  );
}




function WorkOrdersTeaser({ onOpen }: { onOpen: () => void }) {
  const { data } = useMyWorkOrders("active");
  const n = data?.length ?? 0;
  if (!n) return null;
  return (
    <section className="grid gap-2">
      <div className="flex items-center">
        <h2 className="text-sm font-semibold">{tx("My work orders")}</h2>
        <span className="num ml-2 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white">{n}</span>
        <button onClick={onOpen} className="ml-auto text-xs font-semibold text-primary">{tx("See all")}</button>
      </div>
      <MyWorkOrders compact />
    </section>
  );
}
