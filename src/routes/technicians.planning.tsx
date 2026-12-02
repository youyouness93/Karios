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
import { Btn, PageHeader } from "@/components/erp/erp";
import { currentOrg } from "@/lib/current-org";

import { DAY_SHORT } from "@/lib/technicians";
import { tx, appLocale } from "@/lib/i18n";
export const Route = createFileRoute("/technicians/planning")({
  head: () => ({
    meta: [
      { title: tx("Planning — Technicians — Karios") },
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
    case "add_work_day": return tx("Extra work day");
    case "absence": return tx("Absence");
    case "override_hours": return tx("Custom hours");
    case "override_breaks": return tx("Custom breaks");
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
    <div className="flex flex-col">
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? tx("Karios") }, { label: tx("Team") }, { label: tx("Shift planning") }]}
        title={tx("Shift planning")}
        sub={tx("Recurring shifts, absences and exceptions")}
        toolbar={
          <>
            <Link to="/technicians" className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-[13px] font-medium hover:bg-secondary">
              <Users className="size-4" />{" "}{tx("Today")}
            </Link>
            <Btn variant="primary" onClick={() => setModal({ date: new Date() })}>
              <CalendarPlus />{" "}{tx("Add exception")}
            </Btn>
          </>
        }
      />
      <div className="flex flex-col gap-4 p-4 sm:px-5">

      {/* Tech filter */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-xs text-muted-foreground uppercase font-semibold mr-1">{tx("Filter:")}</span>
        <button
          onClick={() => setFilterTechIds(new Set())}
          className={`text-xs px-2.5 py-1 rounded-full border ${filterTechIds.size === 0 ? "bg-primary text-primary-foreground border-primary" : "border-border bg-secondary"}`}
        >
          {tx("All")}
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
          {month.toLocaleDateString(appLocale(), { month: "long", year: "numeric" })}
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
        {DAY_SHORT.map((d) => (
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
    </div>
  );
}

function Legend() {
  const items: { glyph: string; label: string }[] = [
    { glyph: "+", label: tx("Extra work day") },
    { glyph: "−", label: tx("Absence") },
    { glyph: "⏱", label: tx("Custom hours") },
    { glyph: "☕", label: tx("Custom breaks") },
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
