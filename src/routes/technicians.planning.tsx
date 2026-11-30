import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, CalendarDays, CalendarPlus, Users } from "lucide-react";
import {
  useTechnicians,
  useTechnicianExceptions,
} from "@/hooks/use-technicians";
import {
  toDateKey,
  type TechnicianException,
  type Technician,
} from "@/lib/technicians";
import { ExceptionModal } from "@/components/technicians/ExceptionModal";

export const Route = createFileRoute("/technicians/planning")({
  head: () => ({
    meta: [
      { title: "Planning — Technicians — Karios" },
      { name: "description", content: "Monthly planning and exceptions for the maintenance team." },
    ],
  }),
  component: PlanningPage,
});

function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function endOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth() + 1, 0); }

function buildMonthGrid(month: Date): Date[] {
  const first = startOfMonth(month);
  const last = endOfMonth(month);
  // Start grid on the Sunday on/before the 1st
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  // End on the Saturday on/after the last day
  const end = new Date(last);
  end.setDate(last.getDate() + (6 - last.getDay()));
  const days: Date[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    days.push(new Date(d));
  }
  return days;
}

function kindGlyph(k: string): string {
  switch (k) {
    case "add_work_day": return "+";
    case "absence": return "−";
    case "override_hours": return "⏱";
    case "override_breaks": return "☕";
    default: return "?";
  }
}

function kindLabel(k: string): string {
  switch (k) {
    case "add_work_day": return "Extra work day";
    case "absence": return "Absence";
    case "override_hours": return "Custom hours";
    case "override_breaks": return "Custom breaks";
    default: return k;
  }
}

function PlanningPage() {
  const { data: technicians } = useTechnicians();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const fromKey = toDateKey(new Date(month.getFullYear(), month.getMonth() - 1, 1));
  const toKey = toDateKey(new Date(month.getFullYear(), month.getMonth() + 2, 0));
  const { data: exceptions } = useTechnicianExceptions(fromKey, toKey);
  const [filterTechIds, setFilterTechIds] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<{ date?: Date; existing?: TechnicianException } | null>(null);

  const techsById = useMemo(() => {
    const map = new Map<string, Technician>();
    (technicians ?? []).forEach((t) => map.set(t.id, t));
    return map;
  }, [technicians]);

  const days = useMemo(() => buildMonthGrid(month), [month]);
  const todayKey = toDateKey(new Date());

  const byDate = useMemo(() => {
    const map = new Map<string, TechnicianException[]>();
    const active = (exceptions ?? []).filter((e) =>
      filterTechIds.size === 0 ? true : filterTechIds.has(e.technician_id),
    );
    active.forEach((e) => {
      const arr = map.get(e.date) ?? [];
      arr.push(e);
      map.set(e.date, arr);
    });
    return map;
  }, [exceptions, filterTechIds]);

  function toggleFilter(id: string) {
    setFilterTechIds((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  return (
    <div className="min-h-screen flex flex-col p-3 gap-4 sm:p-6 sm:gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link to="/technicians" title="Back to technicians" className="shrink-0 p-2 rounded-md hover:bg-secondary">
            <ArrowLeft className="size-5" />
          </Link>
          <CalendarDays className="size-6 sm:size-7 text-primary shrink-0" />
          <h1 className="truncate text-2xl sm:text-3xl md:text-4xl font-black tracking-wider uppercase">
            Planning
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/technicians"
            className="inline-flex items-center gap-2 rounded-lg bg-secondary text-secondary-foreground px-3 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Users className="size-4" /> Today
          </Link>
          <button
            onClick={() => setModal({ date: new Date() })}
            className="inline-flex items-center gap-2 rounded-lg bg-orange-500 text-white px-3 py-2 text-sm font-semibold hover:opacity-90"
          >
            <CalendarPlus className="size-4" /> Add exception
          </button>
        </div>
      </header>

      {/* Tech filter */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-xs text-muted-foreground uppercase font-semibold mr-1">Filter:</span>
        <button
          onClick={() => setFilterTechIds(new Set())}
          className={`text-xs px-2.5 py-1 rounded-full border ${filterTechIds.size === 0 ? "bg-primary text-primary-foreground border-primary" : "border-border bg-secondary"}`}
        >
          All
        </button>
        {(technicians ?? []).filter((t) => t.active).map((t) => {
          const on = filterTechIds.has(t.id);
          return (
            <button
              key={t.id}
              onClick={() => toggleFilter(t.id)}
              className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${on ? "border-primary" : "border-border bg-secondary"}`}
              style={on ? { backgroundColor: t.color + "33", borderColor: t.color } : undefined}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: t.color }} />
              {t.name}
            </button>
          );
        })}
      </div>

      {/* Month nav */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="p-2 rounded-md hover:bg-secondary"
        >
          <ChevronLeft className="size-5" />
        </button>
        <div className="text-lg sm:text-xl font-bold uppercase tracking-wider">
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </div>
        <button
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="p-2 rounded-md hover:bg-secondary"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1 text-xs text-muted-foreground uppercase font-semibold">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => (
          <div key={d} className="px-2 py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 flex-1">
        {days.map((d) => {
          const key = toDateKey(d);
          const inMonth = d.getMonth() === month.getMonth();
          const isToday = key === todayKey;
          const exs = byDate.get(key) ?? [];
          return (
            <button
              key={key}
              onClick={() => setModal({ date: d })}
              className={`relative min-h-[5.5rem] sm:min-h-[6.5rem] rounded-lg border p-1.5 text-left transition hover:bg-accent/50 ${
                inMonth ? "bg-card border-border" : "bg-muted/30 border-transparent text-muted-foreground"
              } ${isToday ? "ring-2 ring-primary" : ""}`}
            >
              <div className="text-xs font-bold">{d.getDate()}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {exs.slice(0, 5).map((e) => {
                  const t = techsById.get(e.technician_id);
                  return (
                    <span
                      key={e.id}
                      onClick={(ev) => { ev.stopPropagation(); setModal({ date: d, existing: e }); }}
                      title={`${t?.name ?? ""} · ${kindLabel(e.kind)}${e.kind === "absence" && e.shift_start && e.shift_end ? ` ${e.shift_start.slice(0, 5)}–${e.shift_end.slice(0, 5)}` : ""}${e.reason ? " — " + e.reason : ""}`}
                      className="inline-flex items-center justify-center size-5 rounded-full text-white text-[10px] font-bold"
                      style={{ backgroundColor: t?.color ?? "#888" }}
                    >
                      {kindGlyph(e.kind)}
                    </span>
                  );
                })}
                {exs.length > 5 && (
                  <span className="text-[10px] text-muted-foreground font-semibold">+{exs.length - 5}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <Legend />

      {modal && (
        <ExceptionModal
          technicians={(technicians ?? []).filter((t) => t.active)}
          initialDate={modal.date}
          initialTechId={modal.existing?.technician_id}
          existing={modal.existing ?? null}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

function Legend() {
  const items: { glyph: string; label: string }[] = [
    { glyph: "+", label: "Extra work day" },
    { glyph: "−", label: "Absence" },
    { glyph: "⏱", label: "Custom hours" },
    { glyph: "☕", label: "Custom breaks" },
  ];
  return (
    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.glyph} className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center size-5 rounded-full bg-muted text-foreground font-bold">{i.glyph}</span>
          {i.label}
        </span>
      ))}
    </div>
  );
}
