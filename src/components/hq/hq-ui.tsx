import type { StatusTone } from "@/components/erp/erp";
import { StatusPill } from "@/components/erp/erp";
import { cn } from "@/lib/utils";

export const LEAD_STATUS: Record<string, { tone: StatusTone; label: string }> = {
  new: { tone: "down", label: "New" },
  contacted: { tone: "repair", label: "Contacted" },
  demo_done: { tone: "primary", label: "Demo done" },
  pilot: { tone: "pm", label: "Pilot" },
  won: { tone: "running", label: "Won" },
  lost: { tone: "neutral", label: "Lost" },
};

export const ACCOUNT_STATUS: Record<string, { tone: StatusTone; label: string }> = {
  pilot: { tone: "pm", label: "Pilot" },
  active: { tone: "running", label: "Active" },
  past_due: { tone: "down", label: "Past due" },
  cancelled: { tone: "neutral", label: "Cancelled" },
  internal: { tone: "neutral", label: "Internal" },
};

export function LeadPill({ status }: { status: string }) {
  const s = LEAD_STATUS[status] ?? LEAD_STATUS.new;
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

export function AccountPill({ status }: { status: string }) {
  const s = ACCOUNT_STATUS[status] ?? ACCOUNT_STATUS.pilot;
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

export function healthLabel(h: number) {
  return h >= 70 ? "Healthy" : h >= 40 ? "Watch" : "At risk";
}

export function HealthBar({ value, className }: { value: number; className?: string }) {
  const color = value >= 70 ? "bg-status-running" : value >= 40 ? "bg-status-repair" : "bg-status-down";
  return (
    <div className={cn("flex items-center gap-2", className)} title={`${healthLabel(value)} · ${value}/100`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${value}%` }} />
      </div>
      <span className="num text-xs text-muted-foreground">{value}</span>
    </div>
  );
}

export const hqInput =
  "h-9 w-full rounded border border-border bg-card px-2.5 text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

export function fmtDate(iso: string | null | undefined, withTime = false) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleString("en-CA", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
}

export function ago(iso: string | null | undefined) {
  if (!iso) return "never";
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  if (m < 60) return `${Math.max(1, Math.round(m))} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

export function daysUntil(date: string | null | undefined) {
  if (!date) return null;
  return Math.ceil((new Date(`${date}T23:59:59`).getTime() - Date.now()) / 864e5);
}
