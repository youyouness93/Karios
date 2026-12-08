import { useEffect, useMemo, useRef, useState } from "react";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import { Check, CircleAlert, Wrench } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { kioskMachines } from "@/lib/kiosk.functions";
import type { KioskSession } from "./KioskLock";
import { symptomLabel, type Machine } from "@/lib/andon";
import { orgTz } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
type Tile = { machine: Machine; x: number; y: number; width: number; height: number };
type HeatNode = { machine?: Machine; children?: HeatNode[] };

function downtimeMinutes(machine: Machine, now: number) {
  if (machine.status === "running" || !machine.breakdown_started_at) return 0;
  return Math.max(0, Math.floor((now - new Date(machine.breakdown_started_at).getTime()) / 60_000)) || 0;
}

// Live duration with seconds, as shown on the kiosk board (e.g. "1h 57m", "32m 42s").
function kioskDuration(iso: string | null | undefined, nowMs: number): string | null {
  if (!iso) return null;
  const total = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h >= 48) return tx("{0} d {1} h", [Math.floor(h / 24), h % 24]);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

const SINCE_DATE_FMT = { format: (d: Date) => new Intl.DateTimeFormat(appLocale(), { month: "short", day: "numeric", timeZone: orgTz() }).format(d) };
const SINCE_TIME_FMT = { format: (d: Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: orgTz() }).format(d) };

function sinceLabel(iso: string): string {
  const d = new Date(iso);
  return `${SINCE_DATE_FMT.format(d)}, ${SINCE_TIME_FMT.format(d)}`;
}

const GAP = 4;
const STATUS_PRIORITY: Record<Machine["status"], number> = { down: 3, under_repair: 2, pm: 1, running: 0 };

function weight(machine: Machine, now: number) {
  if (machine.status === "running" || machine.status === "pm") return 1;
  // Square-root scaling reveals long incidents without hiding healthy machines.
  const base = Math.min(14, 2 + Math.sqrt(downtimeMinutes(machine, now) / 12));
  // Down machines always outweigh machines already under repair.
  return machine.status === "down" ? base * 1.75 : base;
}

function fallbackTiles(input: Machine[], width: number, height: number, now: number): Tile[] {
  // Incidents first (down, repair, PM), then the rest in their usual order.
  const machines = input
    .map((machine, index) => ({ machine, index }))
    .sort((a, b) =>
      STATUS_PRIORITY[b.machine.status] - STATUS_PRIORITY[a.machine.status] ||
      weight(b.machine, now) - weight(a.machine, now) ||
      a.index - b.index,
    )
    .map((entry) => entry.machine);
  // Choose the most legible regular arrangement (cells about twice as wide as tall).
  const score = (columns: number) => {
    const rows = Math.ceil(machines.length / columns);
    return Math.min((width - GAP * (columns - 1)) / columns / 1.9, (height - GAP * (rows - 1)) / rows);
  };
  let columns = 1;
  for (let c = 2; c <= machines.length; c++) if (score(c) > score(columns)) columns = c;
  const rows = Math.ceil(machines.length / columns);
  const groups = Array.from({ length: rows }, (_, row) => machines.slice(row * columns, (row + 1) * columns));
  // Every row keeps a readable share of the height; only the rest goes to rows
  // with long incidents, so healthy rows are never squashed.
  const rowWeights = groups.map((group) => Math.max(...group.map((machine) => weight(machine, now))));
  const rowTotal = rowWeights.reduce((sum, value) => sum + value, 0);
  const evenShare = (height * 0.7) / rows;
  const extraHeight = height * 0.3;
  let y = 0;
  return groups.flatMap((group, row) => {
    const rowHeight = evenShare + (extraHeight * rowWeights[row]) / rowTotal;
    // Same idea across a row: 70 % shared evenly (based on a full row), 30 % by weight.
    const slot = width / columns;
    const used = slot * group.length;
    const weights = group.map((machine) => weight(machine, now));
    const totalWeight = weights.reduce((sum, value) => sum + value, 0);
    let x = 0;
    const result = group.map((machine, index) => {
      const cellWidth = slot * 0.7 + ((used - slot * 0.7 * group.length) * weights[index]) / totalWeight;
      const tile = { machine, x, y, width: Math.max(0, cellWidth - GAP), height: Math.max(0, rowHeight - GAP) };
      x += cellWidth;
      return tile;
    });
    y += rowHeight;
    return result;
  });
}

function layout(machines: Machine[], width: number, height: number, now: number): Tile[] {
  const root = hierarchy<HeatNode>({ children: machines.map((machine) => ({ machine })) })
    .sum((node) => node.machine ? weight(node.machine, now) : 0)
    .sort((a, b) => {
      const pa = STATUS_PRIORITY[a.data.machine?.status ?? "running"];
      const pb = STATUS_PRIORITY[b.data.machine?.status ?? "running"];
      return pb - pa || (b.value ?? 0) - (a.value ?? 0);
    });
  const mapped = treemap<HeatNode>()
    .size([width, height])
    .tile(treemapSquarify)
    .paddingInner(4)
    .round(true)(root);
  const tiles = mapped.leaves().flatMap((leaf) => leaf.data.machine ? [{
    machine: leaf.data.machine,
    x: leaf.x0,
    y: leaf.y0,
    width: leaf.x1 - leaf.x0,
    height: leaf.y1 - leaf.y0,
  }] : []);
  if (tiles.some((tile) => tile.width < 72 || tile.height < 44)) {
    return fallbackTiles(machines, width, height, now);
  }
  return tiles;
}

export function KioskHeatmap({ now, session }: { now: Date; session: KioskSession }) {
  // The kiosk has no user session: machines come from a PIN-checked server
  // function, polled every 5 seconds.
  const fetchMachines = useServerFn(kioskMachines);
  const { data: machines, isLoading, error } = useQuery({
    queryKey: ["kiosk-machines", session.org],
    queryFn: () => fetchMachines({ data: { orgSlug: session.org, pin: session.pin } }) as Promise<Machine[]>,
    refetchInterval: 5_000,
  });
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = surfaceRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const currentMinute = Math.floor(now.getTime() / 60_000) * 60_000;
  const nowMs = now.getTime();
  const tiles = useMemo(() => {
    if (!machines?.length || !size.width || !size.height) return [];
    return layout(machines, size.width, size.height, currentMinute);
  }, [machines, size.width, size.height, currentMinute]);

  const counts = useMemo(() => ({
    running: machines?.filter((m) => m.status === "running").length ?? 0,
    repair: machines?.filter((m) => m.status === "under_repair").length ?? 0,
    down: machines?.filter((m) => m.status === "down").length ?? 0,
    pm: machines?.filter((m) => m.status === "pm").length ?? 0,
  }), [machines]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b border-border pb-2 text-xs font-bold uppercase sm:text-sm">
        <span className="text-muted-foreground">{tx("Plant overview · {0} machines", [machines?.length ?? 0])}</span>
        <div className="flex items-center gap-3 sm:gap-5">
          <span className="text-status-running">{tx("● {0} running", [counts.running])}</span>
          <span className="text-status-repair">{tx("● {0} repair", [counts.repair])}</span>
          <span className="text-status-down">{tx("● {0} down", [counts.down])}</span>
          {counts.pm > 0 && <span className="text-status-pm">{tx("● {0} PM", [counts.pm])}</span>}
        </div>
      </div>
      <div ref={surfaceRef} className="relative min-h-0 flex-1 overflow-hidden" aria-label={tx("Live machine status heatmap")}>
        {isLoading && <div className="grid h-full place-items-center text-muted-foreground">{tx("Loading…")}</div>}
        {error && <div className="grid h-full place-items-center text-destructive">{(error as Error).message}</div>}
        {!isLoading && !error && !machines?.length && <div className="grid h-full place-items-center text-muted-foreground">{tx("No machines yet")}</div>}
        {tiles.map(({ machine, x, y, width, height }) => {
          const compact = width < 155 || height < 110;
          const tiny = width < 100 || height < 60;
          const isDown = machine.status === "down";
          const isRepair = machine.status === "under_repair";
          const isPm = machine.status === "pm";
          const label = isDown ? tx("Down") : isRepair ? tx("Under repair") : isPm ? tx("Preventive maint.") : tx("Running");
          const duration = isPm ? null : kioskDuration(machine.breakdown_started_at, nowMs);
          const detail = isDown
            ? [symptomLabel(machine.reported_symptom), machine.reported_area].filter(Boolean).join(" · ")
            : null;
          const techs = (isRepair || isPm) && machine.technician_names?.length ? machine.technician_names.join(", ") : null;
          const since = isDown && machine.breakdown_started_at ? sinceLabel(machine.breakdown_started_at) : null;
          const escalated = isDown && !!machine.escalated_at;
          const showDetails = (detail || techs) && width > 120 && height > 130;
          const Icon = isDown ? CircleAlert : isRepair || isPm ? Wrench : Check;
          return (
            <div
              key={machine.id}
              className={`absolute overflow-hidden px-2.5 py-2 ${
                isDown ? "kiosk-alert bg-[color:var(--kiosk-tile-down)]" :
                isRepair ? "bg-[color:var(--kiosk-tile-repair)]" :
                isPm ? "bg-[color:var(--kiosk-tile-pm)]" :
                "bg-[color:var(--kiosk-tile-running)]"
              }`}
              style={{
                left: x,
                top: y,
                width: Math.max(0, width),
                height: Math.max(0, height),
                color: isRepair ? "var(--kiosk-ink-dark)" : "var(--kiosk-ink-light)",
              }}
              title={`${machine.name} · ${label}${duration ? ` · ${duration}` : ""}${detail ? ` · ${detail}` : ""}${techs ? ` · ${techs}` : ""}`}
            >
              <div className="absolute left-2.5 right-8 top-2 flex flex-col items-start gap-1">
                {(machine.status !== "running" || (width >= 120 && height >= 90)) && (
                  <span className={`max-w-full truncate font-bold uppercase leading-none tracking-widest ${tiny ? "text-[9px]" : "text-[11px]"}`}>
                    {label}
                  </span>
                )}
                {escalated && (
                  <span className="bg-[color:var(--kiosk-escalated)] px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-widest text-white">
                    {tx("Escalated")}
                  </span>
                )}
              </div>
              {(machine.status !== "running" || height >= 90) && (
              <div className="absolute right-2 top-2">
                <span className={`grid place-items-center rounded-full border-2 border-current ${tiny ? "h-4 w-4" : compact ? "h-5 w-5" : "h-6 w-6"}`}>
                  <Icon className={tiny ? "h-2.5 w-2.5" : compact ? "h-3 w-3" : "h-3.5 w-3.5"} strokeWidth={2.5} />
                </span>
              </div>
              )}
              <div className={`flex h-full flex-col items-center justify-center text-center ${machine.status !== "running" && height < 90 ? "pt-4" : ""}`}>
                <span className={`block max-w-full overflow-hidden text-ellipsis font-bold uppercase leading-tight ${tiny ? "text-[11px]" : compact || width < 175 || height < 150 ? "text-sm" : "text-xl lg:text-2xl"}`}>
                  {machine.name}
                </span>
                {duration && (
                  <span className={`mt-1 block font-mono font-semibold tabular-nums ${compact ? "text-xs" : "text-lg"}`}>
                    {duration}
                  </span>
                )}
              </div>
              {showDetails && (
                <div
                  className="absolute inset-x-2 bottom-2 space-y-0.5 text-center"
                  style={{ color: isRepair ? "var(--kiosk-ink-dark-detail)" : "var(--kiosk-ink-light-detail)" }}
                >
                  {detail && <span className="block truncate text-[11px] font-bold">{detail}</span>}
                  {techs && <span className="block truncate text-[11px] font-semibold">{techs}</span>}
                  {since && <span className="block truncate text-[10px] opacity-90">{tx("Since")}{" "}{since}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}