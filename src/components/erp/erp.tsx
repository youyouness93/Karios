// Karios ERP building blocks: page header, panels, KPI strip, status pills,
// buttons and record fields. Keep pages consistent by composing these.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

import { tx } from "@/lib/i18n";
// ---------------------------------------------------------------- page header

export type Crumb = { label: string; to?: string };

export function PageHeader({
  crumbs = [],
  title,
  badge,
  sub,
  toolbar,
  tabs,
}: {
  crumbs?: Crumb[];
  title: ReactNode;
  badge?: ReactNode;
  sub?: ReactNode;
  toolbar?: ReactNode;
  tabs?: ReactNode;
}) {
  return (
    <div className="border-b border-border bg-card px-4 pt-2.5 sm:px-5">
      {crumbs.length > 0 && (
        <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {crumbs.map((c, i) => (
            <span key={i} className="inline-flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3" />}
              {c.to ? (
                <Link to={c.to as never} className="hover:text-foreground hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span>{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-2.5 pt-1.5">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {badge}
        {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
        {toolbar && <div className="ml-auto flex flex-wrap items-center gap-1.5">{toolbar}</div>}
      </div>
      {tabs && <div className="-mb-px flex gap-0.5 overflow-x-auto">{tabs}</div>}
    </div>
  );
}

export function PageTab({ active, children, onClick, to, search }: { active?: boolean; children: ReactNode; onClick?: () => void; to?: string; search?: Record<string, unknown> }) {
  const cls = cn(
    "whitespace-nowrap border-b-2 px-3.5 py-2 text-[13px] font-medium transition-colors",
    active ? "border-primary font-semibold text-accent-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
  );
  if (to) {
    return (
      <Link to={to as never} search={search as never} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-4 p-4 sm:px-5", className)}>{children}</div>;
}

export function ToolbarSep() {
  return <span className="mx-1 h-5 w-px bg-border" />;
}

// ---------------------------------------------------------------- buttons

type BtnVariant = "default" | "primary" | "danger" | "ghost";
const BTN: Record<BtnVariant, string> = {
  default: "border-border bg-card text-foreground hover:bg-secondary",
  primary: "border-primary bg-primary text-primary-foreground hover:brightness-110",
  danger: "border-destructive bg-destructive text-destructive-foreground hover:brightness-110",
  ghost: "border-transparent bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground",
};

export function Btn({
  variant = "default",
  size = "md",
  className,
  busy,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg"; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded border font-medium transition disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4",
        size === "sm" ? "h-7 px-2.5 text-xs" : size === "lg" ? "h-11 px-5 text-sm" : "h-8 px-3 text-[13px]",
        BTN[variant],
        className,
      )}
    >
      {busy && <Loader2 className="animate-spin" />}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- panels

export function Panel({ children, className, accent }: { children: ReactNode; className?: string; accent?: "down" | "repair" | "running" | "pm" | "primary" }) {
  const top = accent
    ? {
        down: "border-t-[3px] border-t-status-down",
        repair: "border-t-[3px] border-t-status-repair",
        running: "border-t-[3px] border-t-status-running",
        pm: "border-t-[3px] border-t-status-pm",
        primary: "border-t-[3px] border-t-primary",
      }[accent]
    : "";
  return <section className={cn("min-w-0 overflow-hidden rounded border border-border bg-card", top, className)}>{children}</section>;
}

export function PanelHeader({ title, meta, right }: { title: ReactNode; meta?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3.5 py-2.5">
      <h3 className="text-[13px] font-semibold">{title}</h3>
      {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      {right && <div className="ml-auto flex flex-wrap items-center gap-1.5">{right}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-muted-foreground">
      {icon && <div className="text-muted-foreground/70 [&_svg]:size-8">{icon}</div>}
      <div className="font-semibold text-foreground">{title}</div>
      {children && <div className="max-w-md text-xs">{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- KPIs

export function KpiStrip({ children, cols }: { children: ReactNode; cols?: number }) {
  return (
    <div
      className="grid overflow-hidden rounded border border-border bg-card [&>*]:border-b [&>*]:border-r [&>*]:border-line-soft"
      style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${cols && cols > 5 ? 150 : 170}px, 1fr))` }}
    >
      {children}
    </div>
  );
}

export function Kpi({
  label,
  value,
  unit,
  delta,
  deltaGood,
  hint,
  tone,
  spark,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: string;
  delta?: string;
  deltaGood?: boolean;
  hint?: ReactNode;
  tone?: "down" | "repair";
  spark?: number[];
}) {
  return (
    <div className={cn("relative -mb-px -mr-px px-3.5 py-2.5", tone === "down" && "bg-status-down-soft", tone === "repair" && "bg-status-repair-soft")}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={cn("num mt-1 text-[22px] font-semibold leading-tight", tone === "down" && "text-status-down", tone === "repair" && "text-status-repair")}>
        {value}
        {unit && <small className="ml-0.5 text-xs font-medium text-muted-foreground">{unit}</small>}
      </div>
      {delta && (
        <div className={cn("text-[11px]", deltaGood ? "text-status-running" : "text-status-down")}>{delta}</div>
      )}
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
      {spark && spark.length > 1 && <Sparkline points={spark} className="absolute bottom-3 right-3 hidden xl:block" bad={deltaGood === false} />}
    </div>
  );
}

export function Sparkline({ points, className, bad }: { points: number[]; className?: string; bad?: boolean }) {
  const w = 80;
  const h = 22;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const d = points
    .map((p, k) => `${((k / (points.length - 1)) * w).toFixed(1)},${(h - ((p - min) / (max - min || 1)) * (h - 2) - 1).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={w} height={h} className={className} aria-hidden>
      <polyline points={d} fill="none" stroke={bad ? "var(--status-down)" : "var(--primary)"} strokeWidth="1.5" />
    </svg>
  );
}

// ---------------------------------------------------------------- status

export type StatusTone = "down" | "repair" | "running" | "pm" | "neutral" | "primary";

const TONE: Record<StatusTone, string> = {
  down: "bg-status-down-soft text-status-down",
  repair: "bg-status-repair-soft text-status-repair",
  running: "bg-status-running-soft text-status-running",
  pm: "bg-status-pm-soft text-status-pm",
  neutral: "bg-secondary text-muted-foreground",
  primary: "bg-accent text-accent-foreground",
};

export function StatusPill({ tone, children, plain, className }: { tone: StatusTone; children: ReactNode; plain?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 text-[11px] font-semibold",
        plain ? "" : "uppercase tracking-wide",
        TONE[tone],
        className,
      )}
    >
      <span className="size-[7px] rounded-full bg-current" />
      {children}
    </span>
  );
}

export const MACHINE_STATUS: Record<string, { tone: StatusTone; label: string }> = {
  down: { tone: "down", label: tx("Down") },
  under_repair: { tone: "repair", label: tx("Under repair") },
  pm: { tone: "pm", label: tx("In PM") },
  running: { tone: "running", label: tx("Running") },
};

export function MachineStatusPill({ status }: { status: string }) {
  const s = MACHINE_STATUS[status] ?? { tone: "neutral" as StatusTone, label: status };
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

export const WO_STATUS: Record<string, { tone: StatusTone; label: string }> = {
  open: { tone: "primary", label: tx("Open") },
  in_progress: { tone: "repair", label: tx("In progress") },
  on_hold: { tone: "neutral", label: tx("On hold") },
  done: { tone: "running", label: tx("Done") },
  cancelled: { tone: "neutral", label: tx("Cancelled") },
};

export const WO_PRIORITY: Record<string, { cls: string; label: string }> = {
  low: { cls: "text-muted-foreground", label: tx("Low") },
  medium: { cls: "text-foreground", label: tx("Medium") },
  high: { cls: "text-status-repair font-semibold", label: tx("High") },
  urgent: { cls: "text-status-down font-semibold", label: tx("Urgent") },
};

export const WO_TYPE_LABEL: Record<string, string> = {
  corrective: tx("Corrective"),
  preventive: tx("Preventive"),
  inspection: tx("Inspection"),
  improvement: tx("Improvement"),
  safety: tx("Safety"),
};

// ---------------------------------------------------------------- record fields

export function Fields({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 [&>*]:border-b [&>*]:border-line-soft sm:[&>*]:border-r",
        cols === 2 && "sm:grid-cols-2",
        cols === 3 && "sm:grid-cols-2 lg:grid-cols-3",
        cols === 4 && "sm:grid-cols-2 lg:grid-cols-4",
      )}
    >
      {children}
    </div>
  );
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("-mb-px -mr-px min-w-0 px-3.5 py-2.5", className)}>
      <div className="mb-0.5 text-[11px] text-muted-foreground">{label}</div>
      <div className="min-w-0 break-words font-medium">{children}</div>
    </div>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-sm border border-border bg-card px-2 text-xs text-muted-foreground", className)}>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- modal

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]" onMouseDown={onClose}>
      <div
        className={cn("w-full overflow-hidden rounded border border-border bg-card shadow-xl", wide ? "max-w-3xl" : "max-w-lg")}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center border-b border-border bg-secondary px-4 py-2.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="ml-auto text-muted-foreground hover:text-foreground" aria-label={tx("Close")}>
            ✕
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-border bg-secondary px-4 py-2.5">{footer}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- time helpers

export function fmtDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const min = Math.floor(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${String(min % 60).padStart(2, "0")}`;
  return tx("{0} d {1} h", [Math.floor(h / 24), h % 24]);
}

export function fmtClock(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "--:--";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
