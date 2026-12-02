import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, Pencil, Trash2, X, Users, Clock, CalendarPlus, CalendarDays, AlertCircle, CalendarIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { useMachines } from "@/hooks/use-machines";
import {
  useTechnicians,
  useTechnicianBreaks,
  useTechnicianExceptions,
  useExceptionBreaks,
  useRepairHistoryForDate,
} from "@/hooks/use-technicians";
import type { RepairRecord } from "@/lib/andon";
import {
  computeStatusWithExceptions,
  computeInitials,
  formatHm,
  timeToMinutes,
  toDateKey,
  findException,
  resolveEffectiveDay,
  DAY_KEYS,
  DAY_SHORT,
  PALETTE,
  createTechnician,
  updateTechnician,
  deleteTechnician,
  replaceBreaksForTech,
  type Technician,
  type TechnicianBreak,
  type TechnicianException,
  type ExceptionBreak,
  type TechnicianInput,
  type TechnicianStatus,
} from "@/lib/technicians";
import { ExceptionModal } from "@/components/technicians/ExceptionModal";
import { Btn, PageHeader } from "@/components/erp/erp";
import { currentOrg } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
export const Route = createFileRoute("/technicians/")({
  head: () => ({
    meta: [
      { title: tx("Technicians — Karios") },
      { name: "description", content: "Maintenance team availability, shifts and breaks." },
    ],
  }),
  component: TechniciansPage,
});

type ModalState =
  | { kind: "none" }
  | { kind: "edit"; tech: Technician | null }
  | { kind: "delete"; tech: Technician }
  | { kind: "exception"; techId?: string; existing?: TechnicianException };

function TechniciansPage() {
  const { data: machines } = useMachines();
  const { data: technicians } = useTechnicians();
  const { data: breaks } = useTechnicianBreaks();
  const { data: exceptionsAll } = useTechnicianExceptions();
  const [now, setNow] = useState(() => new Date());
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [showInactive, setShowInactive] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const todayKey = toDateKey(now);
  const todayExceptions = useMemo(
    () => (exceptionsAll ?? []).filter((e) => e.date === todayKey),
    [exceptionsAll, todayKey],
  );
  const upcomingByTech = useMemo(() => {
    const map = new Map<string, TechnicianException[]>();
    (exceptionsAll ?? [])
      .filter((e) => e.date > todayKey)
      .slice(0, 200)
      .forEach((e) => {
        const arr = map.get(e.technician_id) ?? [];
        arr.push(e);
        map.set(e.technician_id, arr);
      });
    return map;
  }, [exceptionsAll, todayKey]);

  const todayExceptionIds = useMemo(() => todayExceptions.map((e) => e.id), [todayExceptions]);
  const { data: todayExceptionBreaks } = useExceptionBreaks(todayExceptionIds);
  const breaksByException = useMemo(() => {
    const map = new Map<string, ExceptionBreak[]>();
    (todayExceptionBreaks ?? []).forEach((b) => {
      const arr = map.get(b.exception_id) ?? [];
      arr.push(b);
      map.set(b.exception_id, arr);
    });
    return map;
  }, [todayExceptionBreaks]);

  // Selected-date exceptions (drives the timeline section)
  const selectedKey = toDateKey(selectedDate);
  const isToday = selectedKey === todayKey;
  const selectedExceptions = useMemo(
    () => (exceptionsAll ?? []).filter((e) => e.date === selectedKey),
    [exceptionsAll, selectedKey],
  );
  const selectedExceptionIds = useMemo(() => selectedExceptions.map((e) => e.id), [selectedExceptions]);
  const { data: selectedExceptionBreaks } = useExceptionBreaks(selectedExceptionIds);
  const breaksBySelectedException = useMemo(() => {
    const map = new Map<string, ExceptionBreak[]>();
    (selectedExceptionBreaks ?? []).forEach((b) => {
      const arr = map.get(b.exception_id) ?? [];
      arr.push(b);
      map.set(b.exception_id, arr);
    });
    return map;
  }, [selectedExceptionBreaks]);
  const { data: selectedHistory } = useRepairHistoryForDate(selectedDate);

  const techList = useMemo(() => {
    const list = technicians ?? [];
    return showInactive ? list : list.filter((t) => t.active);
  }, [technicians, showInactive]);

  const breaksByTech = useMemo(() => {
    const map = new Map<string, TechnicianBreak[]>();
    (breaks ?? []).forEach((b) => {
      const arr = map.get(b.technician_id) ?? [];
      arr.push(b);
      map.set(b.technician_id, arr);
    });
    return map;
  }, [breaks]);

  const statuses = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStatusWithExceptions>>();
    techList.forEach((t) => {
      const ex = findException(todayExceptions, t.id, todayKey);
      const exBreaks = ex ? (breaksByException.get(ex.id) ?? []) : [];
      map.set(t.id, computeStatusWithExceptions(t, breaksByTech.get(t.id) ?? [], ex, exBreaks, machines ?? [], now));
    });
    return map;
  }, [techList, breaksByTech, todayExceptions, todayKey, breaksByException, machines, now]);

  const counts = useMemo(() => {
    const c: Record<TechnicianStatus, number> = { available: 0, busy: 0, on_break: 0, off_shift: 0 };
    statuses.forEach((s) => { c[s.status as TechnicianStatus] += 1; });
    return c;
  }, [statuses]);

  const sorted = useMemo(() => {
    const rank: Record<TechnicianStatus, number> = { busy: 0, available: 1, on_break: 2, off_shift: 3 };
    return [...techList].sort((a, b) => {
      if (!a.active && b.active) return 1;
      if (a.active && !b.active) return -1;
      const sa = (statuses.get(a.id)?.status ?? "off_shift") as TechnicianStatus;
      const sb = (statuses.get(b.id)?.status ?? "off_shift") as TechnicianStatus;
      if (rank[sa] !== rank[sb]) return rank[sa] - rank[sb];
      return a.name.localeCompare(b.name);
    });
  }, [techList, statuses]);

  return (
    <div className="flex flex-col">
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? tx("Karios") }, { label: tx("Team") }, { label: tx("Technicians") }]}
        title={tx("Technicians")}
        sub={tx("{0} available · {1} busy · {2} on break · {3} off shift", [counts.available, counts.busy, counts.on_break, counts.off_shift])}
        toolbar={
          <>
            <Link to="/technicians/planning" className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-[13px] font-medium hover:bg-secondary">
              <CalendarDays className="size-4" />{" "}{tx("Planning")}
            </Link>
            <Btn onClick={() => setModal({ kind: "exception" })}>
              <CalendarPlus />{" "}{tx("Add exception")}
            </Btn>
            <Btn variant="primary" onClick={() => setModal({ kind: "edit", tech: null })}>
              <Plus />{" "}{tx("Add technician")}
            </Btn>
          </>
        }
      />
      <div className="flex flex-col gap-4 p-4 sm:px-5">
      <header>
        <div className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <CounterPill label={tx("Available")} value={counts.available} color="bg-status-running" />
          <CounterPill label={tx("Busy")} value={counts.busy} color="bg-status-down" />
          <CounterPill label={tx("On break")} value={counts.on_break} color="bg-amber-500" />
          <CounterPill label={tx("Off shift")} value={counts.off_shift} color="bg-muted-foreground" />
          <label className="ml-auto inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="accent-primary"
            />
            {tx("Show inactive")}
          </label>
        </div>
      </header>

      {/* Grid of cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
        {sorted.map((t) => (
          <TechnicianCard
            key={t.id}
            tech={t}
            info={statuses.get(t.id)!}
            upcoming={upcomingByTech.get(t.id) ?? []}
            onEdit={() => setModal({ kind: "edit", tech: t })}
            onDelete={() => setModal({ kind: "delete", tech: t })}
            onAddException={() => setModal({ kind: "exception", techId: t.id })}
            onEditException={(e) => setModal({ kind: "exception", techId: t.id, existing: e })}
          />
        ))}
        {sorted.length === 0 && (
          <div className="col-span-full text-center text-muted-foreground py-10">
            {tx("No technicians yet. Click \"Add technician\" to start.")}
          </div>
        )}
      </section>

      {/* Timeline */}
      {techList.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Clock className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {isToday ? tx("Today's timeline") : tx("Timeline · {0}", [selectedDate.toLocaleDateString(appLocale(), { weekday: "short", month: "short", day: "numeric" })])}
            </h2>
            <div className="ml-auto flex items-center gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    className={cn(
                      "inline-flex items-center gap-2 rounded-md bg-secondary px-3 py-1.5 text-xs font-semibold hover:opacity-90",
                    )}
                  >
                    <CalendarIcon className="size-3.5" />
                    {selectedDate.toLocaleDateString(appLocale(), { month: "short", day: "numeric", year: "numeric" })}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(d) => d && setSelectedDate(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              {!isToday && (
                <button
                  onClick={() => setSelectedDate(new Date())}
                  className="rounded-md bg-secondary px-3 py-1.5 text-xs font-semibold hover:opacity-90"
                >
                  {tx("Today")}
                </button>
              )}
            </div>
          </div>
          <Timeline
            technicians={sorted.filter((t) => t.active)}
            breaksByTech={breaksByTech}
            dayExceptions={selectedExceptions}
            breaksByException={breaksBySelectedException}
            machines={machines ?? []}
            history={selectedHistory ?? []}
            date={selectedDate}
            isToday={isToday}
            now={now}
          />
        </section>
      )}

      {modal.kind === "edit" && (
        <EditModal
          tech={modal.tech}
          existingBreaks={modal.tech ? (breaksByTech.get(modal.tech.id) ?? []) : []}
          onClose={() => setModal({ kind: "none" })}
        />
      )}
      {modal.kind === "delete" && (
        <DeleteModal
          tech={modal.tech}
          busyOnMachines={(machines ?? []).filter(
            (m) => m.status === "under_repair" && (m.technician_names ?? []).includes(modal.tech.name),
          )}
          onClose={() => setModal({ kind: "none" })}
        />
      )}
      {modal.kind === "exception" && (
        <ExceptionModal
          technicians={(technicians ?? []).filter((t) => t.active)}
          initialTechId={modal.techId}
          existing={modal.existing}
          existingBreaks={
            modal.existing ? (breaksByException.get(modal.existing.id) ?? []) : []
          }
          onClose={() => setModal({ kind: "none" })}
        />
      )}
      </div>
    </div>
  );
}

function CounterPill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`size-2.5 rounded-full ${color}`} />
      <span className="font-semibold">{value}</span>
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}

function TechnicianCard({
  tech,
  info,
  upcoming,
  onEdit,
  onDelete,
  onAddException,
  onEditException,
}: {
  tech: Technician;
  info: ReturnType<typeof computeStatusWithExceptions>;
  upcoming: TechnicianException[];
  onEdit: () => void;
  onDelete: () => void;
  onAddException: () => void;
  onEditException: (e: TechnicianException) => void;
}) {
  const accent =
    info.status === "available"
      ? "border-status-running/60 bg-status-running/5"
      : info.status === "busy"
        ? "border-status-down bg-status-down/10"
        : info.status === "on_break"
          ? "border-amber-500/70 bg-amber-500/10"
          : "border-border bg-card";

  const stripe =
    info.status === "available"
      ? "bg-status-running"
      : info.status === "busy"
        ? "bg-status-down"
        : info.status === "on_break"
          ? "bg-amber-500"
          : "bg-muted-foreground";

  const dayLabel = buildDayLabel(tech);

  return (
    <div className={`relative rounded-xl border-2 overflow-hidden ${accent} ${!tech.active ? "opacity-50" : ""}`}>
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${stripe}`} />
      {info.isException && (
        <div className="absolute top-0 right-0 left-1.5 h-1 bg-orange-500" title={tx("Exception today")} />
      )}
      <div className="pl-4 pr-3 py-3 sm:pl-5 sm:pr-4 sm:py-4 flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <div
            className="size-12 sm:size-14 rounded-full flex items-center justify-center text-white font-black text-lg shrink-0"
            style={{ backgroundColor: tech.color }}
          >
            {tech.initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Link
                to="/technicians/$id"
                params={{ id: tech.id }}
                className="font-bold truncate hover:underline"
              >
                {tech.name}
              </Link>
              {info.isException && (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-bold px-1.5 py-0.5 uppercase tracking-wider"
                  title={tx("Today's schedule is modified")}
                >
                  <AlertCircle className="size-3" />{" "}{tx("Exception")}
                </span>
              )}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {formatHm(tech.shift_start)} → {formatHm(tech.shift_end)} · {dayLabel}
            </div>
            {!tech.active && (
              <div className="text-xs text-muted-foreground italic mt-0.5">{tx("Inactive")}</div>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onAddException}
              title={tx("Add exception")}
              className="p-1.5 rounded hover:bg-accent text-orange-500"
            >
              <CalendarPlus className="size-4" />
            </button>
            <button
              onClick={onEdit}
              title={tx("Edit")}
              className="p-1.5 rounded hover:bg-accent"
            >
              <Pencil className="size-4" />
            </button>
            <button
              onClick={onDelete}
              title={tx("Delete")}
              className="p-1.5 rounded hover:bg-destructive/20 text-destructive"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>

        <StatusBlock info={info} />

        {upcoming.length > 0 && (
          <div className="text-xs space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-wider font-semibold text-[10px]">{tx("Upcoming")}</div>
            {upcoming.slice(0, 3).map((e) => (
              <button
                key={e.id}
                onClick={() => onEditException(e)}
                className="block text-left w-full hover:underline truncate"
              >
                <span className="font-semibold">{formatDateShort(e.date)}</span>{" "}
                <span className="text-muted-foreground">· {kindLabel(e.kind)}</span>
                {e.reason && <span className="text-muted-foreground"> — {e.reason}</span>}
              </button>
            ))}
            {upcoming.length > 3 && (
              <Link to="/technicians/planning" className="text-primary hover:underline text-[11px]">
                {tx("+{0} more →", [upcoming.length - 3])}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function kindLabel(k: string): string {
  switch (k) {
    case "add_work_day": return tx("Extra work day");
    case "absence": return tx("Absence");
    case "override_hours": return tx("Custom hours");
    case "override_breaks": return tx("Custom breaks");
    default: return k;
  }
}

function formatDateShort(s: string): string {
  const d = new Date(s + "T00:00:00");
  return d.toLocaleDateString(appLocale(), { weekday: "short", month: "short", day: "numeric" });
}

function StatusBlock({ info }: { info: ReturnType<typeof computeStatusWithExceptions> }) {
  if (info.status === "available") {
    return (
      <div className="rounded-lg bg-status-running/15 px-3 py-2 text-sm">
        <span className="font-bold text-status-running">{tx("Available")}</span>
      </div>
    );
  }
  if (info.status === "busy") {
    return (
      <div className="rounded-lg bg-status-down/15 px-3 py-2 text-sm space-y-1">
        <div className="font-bold text-status-down uppercase tracking-wide text-xs">{tx("On repair")}</div>
        {info.machines.map((m) => (
          <Link
            key={m.id}
            to="/machine/$id"
            params={{ id: Number(m.id) }}
            className="block font-semibold hover:underline"
          >
            {m.name} <span className="text-muted-foreground font-normal">{tx("· {0} min", [m.sinceMinutes])}</span>
          </Link>
        ))}
      </div>
    );
  }
  if (info.status === "on_break") {
    return (
      <div className="rounded-lg bg-amber-500/15 px-3 py-2 text-sm">
        <span className="font-bold text-amber-600 dark:text-amber-400">{info.activeBreak?.label ?? tx("Break")}</span>
        <span className="text-muted-foreground">{" "}{tx("· ends")}{" "}{formatHm(info.activeBreak?.end_time ?? "")}</span>
      </div>
    );
  }
  return (
    <div className="rounded-lg bg-muted px-3 py-2 text-sm">
      <span className="font-bold text-muted-foreground">{tx("Off shift")}</span>
      {info.nextShiftLabel && info.nextShiftLabel !== "—" && (
        <span className="text-muted-foreground">{" "}{tx("· next")}{" "}{info.nextShiftLabel}</span>
      )}
    </div>
  );
}

function buildDayLabel(tech: Technician): string {
  const days = DAY_KEYS.map((k, i) => (tech[k] ? DAY_SHORT[i] : null)).filter(Boolean) as string[];
  if (days.length === 7) return tx("Every day");
  if (days.length === 5 && tech.works_mon && tech.works_fri && !tech.works_sat && !tech.works_sun) return "Mon–Fri";
  return days.join(" ");
}

// ---------- Timeline ----------

function Timeline({
  technicians,
  breaksByTech,
  dayExceptions,
  breaksByException,
  machines,
  history,
  date,
  isToday,
  now,
}: {
  technicians: Technician[];
  breaksByTech: Map<string, TechnicianBreak[]>;
  dayExceptions: TechnicianException[];
  breaksByException: Map<string, ExceptionBreak[]>;
  machines: { id: number; name: string; status: string; technician_names: string[]; acknowledged_at: string | null }[];
  history: RepairRecord[];
  date: Date;
  isToday: boolean;
  now: Date;
}) {
  const totalMinutes = 24 * 60;
  const nowPct = ((now.getHours() * 60 + now.getMinutes()) / totalMinutes) * 100;
  const dateKey = toDateKey(date);

  const machineNameById = useMemo(() => {
    const m = new Map<number, string>();
    machines.forEach((x) => m.set(x.id, x.name));
    return m;
  }, [machines]);

  // Day window [00:00, 24:00) in ms for the selected date
  const dayStart = new Date(date); dayStart.setHours(0, 0, 0, 0);
  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        {/* Hour axis */}
        <div className="relative h-5 ml-32">
          {Array.from({ length: 13 }).map((_, i) => {
            const h = i * 2;
            return (
              <div
                key={i}
                className="absolute top-0 text-[10px] text-muted-foreground -translate-x-1/2"
                style={{ left: `${(h / 24) * 100}%` }}
              >
                {String(h).padStart(2, "0")}h
              </div>
            );
          })}
        </div>

        <div className="space-y-1.5">
          {technicians.map((t) => {
            const exception = findException(dayExceptions, t.id, dateKey);
            const exBreaks = exception ? (breaksByException.get(exception.id) ?? []) : [];
            const day = resolveEffectiveDay(t, breaksByTech.get(t.id) ?? [], exception, exBreaks, date);
            const techHistory = history.filter((h) => h.technician_names.includes(t.name));
            return (
              <TimelineRow
                key={t.id}
                tech={t}
                day={day}
                exception={exception}
                machines={isToday ? machines : []}
                history={techHistory}
                machineNameById={machineNameById}
                dayStartMs={dayStartMs}
                dayEndMs={dayEndMs}
                nowPct={nowPct}
                showNow={isToday}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TimelineRow({
  tech,
  day,
  exception,
  machines,
  history,
  machineNameById,
  dayStartMs,
  dayEndMs,
  nowPct,
  showNow,
}: {
  tech: Technician;
  day: ReturnType<typeof resolveEffectiveDay>;
  exception: TechnicianException | undefined;
  machines: { id: number; name: string; status: string; technician_names: string[]; acknowledged_at: string | null }[];
  history: RepairRecord[];
  machineNameById: Map<number, string>;
  dayStartMs: number;
  dayEndMs: number;
  nowPct: number;
  showNow: boolean;
}) {
  const totalMinutes = 24 * 60;

  const shiftSegments = day ? computeShiftSegmentsFromTimes(day.shift_start, day.shift_end) : [];
  const breaks = day?.breaks ?? [];

  const busyMachines = machines.filter(
    (m) => m.status === "under_repair" && m.technician_names.includes(tech.name) && m.acknowledged_at,
  );

  const isException = !!exception;
  const isAbsent = exception?.kind === "absence";

  // Helper: convert a ms timestamp to minutes-since-day-start, clamped
  function toDayMin(ms: number): number {
    return Math.max(0, Math.min(totalMinutes, (ms - dayStartMs) / 60000));
  }
  function pad2(n: number) { return String(n).padStart(2, "0"); }
  function hhmmFromDayMin(min: number) {
    const h = Math.floor(min / 60) % 24;
    const m = Math.floor(min % 60);
    return `${pad2(h)}:${pad2(m)}`;
  }

  return (
    <div className="flex items-center gap-2">
      <div className="w-30 shrink-0 flex items-center gap-2 pr-2" style={{ width: 120 }}>
        <div
          className="size-6 rounded-full flex items-center justify-center text-white text-[10px] font-black shrink-0"
          style={{ backgroundColor: tech.color }}
        >
          {tech.initials}
        </div>
        <span className="text-xs font-semibold truncate">{tech.name}</span>
      </div>

      <div
        className={`relative flex-1 h-8 rounded ${isAbsent ? "bg-orange-500/15" : "bg-muted/30"}`}
        title={isException ? tx("Exception today{0}", [exception?.reason ? ` — ${exception.reason}` : ""]) : undefined}
      >
        {isException && (
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-orange-500 rounded-t" />
        )}
        {isAbsent && (
          <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider z-10">
            {tx("Absent")}{" "}{exception?.reason ? `· ${exception.reason}` : ""}
          </div>
        )}
        {shiftSegments.map((seg, i) => (
          <div
            key={`shift-${i}`}
            className="absolute inset-y-0 bg-status-running/20 border-y-2 border-status-running/50"
            style={{ left: `${(seg.start / totalMinutes) * 100}%`, width: `${((seg.end - seg.start) / totalMinutes) * 100}%` }}
            title={day ? tx("Active {0} → {1}", [formatHm(day.shift_start), formatHm(day.shift_end)]) : undefined}
          />
        ))}
        {breaks.map((b, i) => {
          const s = timeToMinutes(b.start_time);
          const e = timeToMinutes(b.end_time);
          return (
            <div
              key={`br-${i}`}
              className="absolute top-1 bottom-1 bg-amber-500/80 rounded-sm"
              style={{ left: `${(s / totalMinutes) * 100}%`, width: `${((e - s) / totalMinutes) * 100}%` }}
              title={`${b.label} ${formatHm(b.start_time)}–${formatHm(b.end_time)}`}
            />
          );
        })}
        {/* Closed repairs from history — clipped to shift windows */}
        {day && history.flatMap((h) => {
          const startMs = new Date(h.acknowledged_at).getTime();
          const endMs = new Date(h.closed_at).getTime();
          if (endMs <= dayStartMs || startMs >= dayEndMs) return [];
          const s = toDayMin(startMs);
          const e = toDayMin(endMs);
          const name = machineNameById.get(h.machine_id) ?? `Machine #${h.machine_id}`;
          return shiftSegments.flatMap((w, wi) => {
            const cs = Math.max(s, w.start);
            const ce = Math.min(e, w.end);
            if (ce <= cs) return [];
            const width = Math.max(0.3, ce - cs);
            return [(
              <div
                key={`hist-${h.id}-${wi}`}
                className="absolute top-0.5 bottom-0.5 bg-status-down rounded"
                style={{ left: `${(cs / totalMinutes) * 100}%`, width: `${(width / totalMinutes) * 100}%` }}
                title={tx("Repaired {0} · {1}–{2}", [name, hhmmFromDayMin(cs), hhmmFromDayMin(ce)])}
              />
            )];
          });
        })}
        {/* Ongoing live repairs (today only) — clipped to shift windows */}
        {day && busyMachines.flatMap((m) => {
          const ack = new Date(m.acknowledged_at!);
          const nowDate = new Date();
          const ackIsToday = ack.toDateString() === nowDate.toDateString();
          if (!ackIsToday) return [];
          const startMin = ack.getHours() * 60 + ack.getMinutes();
          const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
          return shiftSegments.flatMap((w, wi) => {
            const cs = Math.max(startMin, w.start);
            const ce = Math.min(nowMin, w.end);
            if (ce <= cs) return [];
            const width = Math.max(2, ce - cs);
            return [(
              <div
                key={`rep-${m.id}-${wi}`}
                className="absolute top-0.5 bottom-0.5 bg-status-down rounded"
                style={{ left: `${(cs / totalMinutes) * 100}%`, width: `${(width / totalMinutes) * 100}%` }}
                title={tx("Repairing {0}", [m.name])}
              />
            )];
          });
        })}
        {showNow && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-foreground/70"
            style={{ left: `${nowPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

function computeShiftSegmentsFromTimes(startStr: string, endStr: string): { start: number; end: number }[] {
  const start = timeToMinutes(startStr);
  const end = timeToMinutes(endStr);
  if (end > start) return [{ start, end }];
  const total = 24 * 60;
  return [
    { start: 0, end },
    { start, end: total },
  ];
}

// ---------- Modals ----------

function EditModal({
  tech,
  existingBreaks,
  onClose,
}: {
  tech: Technician | null;
  existingBreaks: TechnicianBreak[];
  onClose: () => void;
}) {
  const isNew = tech === null;
  const [form, setForm] = useState<TechnicianInput>(() => ({
    name: tech?.name ?? "",
    initials: tech?.initials ?? "",
    color: tech?.color ?? PALETTE[0],
    active: tech?.active ?? true,
    shift_start: (tech?.shift_start ?? "06:00").slice(0, 5),
    shift_end: (tech?.shift_end ?? "14:00").slice(0, 5),
    works_sun: tech?.works_sun ?? false,
    works_mon: tech?.works_mon ?? true,
    works_tue: tech?.works_tue ?? true,
    works_wed: tech?.works_wed ?? true,
    works_thu: tech?.works_thu ?? true,
    works_fri: tech?.works_fri ?? true,
    works_sat: tech?.works_sat ?? false,
  }));
  const [breaks, setBreaks] = useState<{ label: string; start_time: string; end_time: string }[]>(
    () => existingBreaks.map((b) => ({ label: b.label, start_time: b.start_time.slice(0, 5), end_time: b.end_time.slice(0, 5) })),
  );
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function update<K extends keyof TechnicianInput>(k: K, v: TechnicianInput[K]) {
    setForm((p) => ({ ...p, [k]: v }));
    if (k === "name" && typeof v === "string" && (!form.initials || form.initials === computeInitials(form.name))) {
      setForm((p) => ({ ...p, initials: computeInitials(v) }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!form.name.trim()) { setErr(tx("Name is required")); return; }
    if (!form.initials.trim()) { setErr(tx("Initials are required")); return; }
    setSubmitting(true); setErr(null);
    try {
      const payload = { ...form, initials: form.initials.toUpperCase().slice(0, 4) };
      let id: string;
      if (isNew) {
        const created = await createTechnician(payload);
        id = created.id;
      } else {
        await updateTechnician(tech!.id, payload);
        id = tech!.id;
      }
      const cleanBreaks = breaks
        .filter((b) => b.start_time && b.end_time && timeToMinutes(b.end_time) > timeToMinutes(b.start_time))
        .map((b) => ({ label: b.label.trim() || tx("Break"), start_time: b.start_time, end_time: b.end_time }));
      await replaceBreaksForTech(id, cleanBreaks);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tx("Failed to save"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalShell onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wider">
            {isNew ? tx("Add technician") : tx("Edit technician")}
          </h2>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-accent">
            <X className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">{tx("Name")}</label>
            <input
              autoFocus
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary"
              placeholder={tx("John Smith")}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">{tx("Initials")}</label>
            <input
              value={form.initials}
              onChange={(e) => update("initials", e.target.value.toUpperCase().slice(0, 4))}
              className="w-20 rounded-lg bg-secondary px-3 py-2 text-base text-center font-bold outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground">{tx("Color")}</label>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => update("color", c)}
                className={`size-8 rounded-full border-2 ${form.color === c ? "border-foreground" : "border-transparent"}`}
                style={{ backgroundColor: c }}
              />
            ))}
            <input
              type="color"
              value={form.color}
              onChange={(e) => update("color", e.target.value)}
              className="size-8 rounded cursor-pointer bg-transparent"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">{tx("Shift start")}</label>
            <input
              type="time"
              value={form.shift_start}
              onChange={(e) => update("shift_start", e.target.value)}
              className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">{tx("Shift end")}</label>
            <input
              type="time"
              value={form.shift_end}
              onChange={(e) => update("shift_end", e.target.value)}
              className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground">{tx("Working days")}</label>
          <div className="grid grid-cols-7 gap-1">
            {DAY_KEYS.map((k, i) => {
              const on = form[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => update(k, !on)}
                  className={`py-2 rounded text-xs font-bold uppercase ${
                    on ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {DAY_SHORT[i].slice(0, 2)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-muted-foreground">{tx("Breaks")}</label>
            <button
              type="button"
              onClick={() => setBreaks((p) => [...p, { label: tx("Break"), start_time: "12:00", end_time: "12:30" }])}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <Plus className="size-3" />{" "}{tx("Add break")}
            </button>
          </div>
          {breaks.length === 0 && (
            <div className="text-xs text-muted-foreground italic">{tx("No breaks configured.")}</div>
          )}
          {breaks.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
              <input
                value={b.label}
                onChange={(e) => setBreaks((p) => p.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                placeholder={tx("Label")}
                className="rounded-lg bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
              <input
                type="time"
                value={b.start_time}
                onChange={(e) => setBreaks((p) => p.map((x, j) => (j === i ? { ...x, start_time: e.target.value } : x)))}
                className="rounded-lg bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
              <input
                type="time"
                value={b.end_time}
                onChange={(e) => setBreaks((p) => p.map((x, j) => (j === i ? { ...x, end_time: e.target.value } : x)))}
                className="rounded-lg bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="button"
                onClick={() => setBreaks((p) => p.filter((_, j) => j !== i))}
                className="p-1.5 rounded hover:bg-destructive/20 text-destructive"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => update("active", e.target.checked)}
            className="accent-primary size-4"
          />
          <span className="text-sm">{tx("Active (shows in technician picker)")}</span>
        </label>

        {err && <div className="text-sm text-destructive">{err}</div>}

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="py-3 rounded-lg bg-primary text-primary-foreground font-bold uppercase tracking-wider disabled:opacity-50"
          >
            {submitting ? "…" : isNew ? tx("Add") : tx("Save")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-3 rounded-lg bg-secondary text-secondary-foreground font-bold uppercase tracking-wider"
          >
            {tx("Cancel")}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function DeleteModal({
  tech,
  busyOnMachines,
  onClose,
}: {
  tech: Technician;
  busyOnMachines: { id: number; name: string }[];
  onClose: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmHard, setConfirmHard] = useState(false);

  async function setInactive() {
    if (submitting) return;
    setSubmitting(true); setErr(null);
    try {
      await updateTechnician(tech.id, { active: false });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tx("Failed"));
    } finally { setSubmitting(false); }
  }

  async function hardDelete() {
    if (submitting) return;
    setSubmitting(true); setErr(null);
    try {
      await deleteTechnician(tech.id);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tx("Failed"));
    } finally { setSubmitting(false); }
  }

  const blockedByCurrentWork = busyOnMachines.length > 0;

  return (
    <ModalShell onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wider text-destructive">
            {tx("Remove technician")}
          </h2>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-accent">
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-2 text-sm">
          <div>
            <span className="text-muted-foreground">{tx("Technician:")}</span>{" "}
            <span className="font-bold">{tech.name}</span>
          </div>
          {blockedByCurrentWork && (
            <div className="rounded-lg bg-status-down/15 border border-status-down/40 p-3 text-status-down">
              {tx("Cannot remove: currently assigned to {0}. Close those repairs first.", [busyOnMachines.map((m) => m.name).join(", ")])}
            </div>
          )}
        </div>

        {!blockedByCurrentWork && (
          <>
            <div className="space-y-2">
              <button
                onClick={setInactive}
                disabled={submitting}
                className="w-full py-3 rounded-lg bg-secondary text-secondary-foreground font-bold disabled:opacity-50 text-left px-4"
              >
                <div className="text-base">{tx("Set inactive (recommended)")}</div>
                <div className="text-xs text-muted-foreground font-normal">
                  {tx("Hidden from pickers but kept in repair history.")}
                </div>
              </button>

              <div className="rounded-lg border border-destructive/40 p-3 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={confirmHard}
                    onChange={(e) => setConfirmHard(e.target.checked)}
                    className="accent-destructive size-4 mt-0.5"
                  />
                  <span>
                    {tx("I understand permanent deletion will affect repair history attribution.")}
                  </span>
                </label>
                <button
                  onClick={hardDelete}
                  disabled={!confirmHard || submitting}
                  className="w-full py-2.5 rounded-lg bg-destructive text-destructive-foreground font-bold text-sm disabled:opacity-50"
                >
                  {tx("Permanently delete")}
                </button>
              </div>
            </div>
          </>
        )}

        {err && <div className="text-sm text-destructive">{err}</div>}

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-lg bg-secondary text-secondary-foreground font-bold text-sm"
        >
          {tx("Close")}
        </button>
      </div>
    </ModalShell>
  );
}

function ModalShell({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-border bg-card p-5 sm:p-6 shadow-2xl my-auto"
      >
        {children}
      </div>
    </div>
  );
}
