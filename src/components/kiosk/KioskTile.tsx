import { CheckCircle2, AlertTriangle, Wrench } from "lucide-react";
import type { Machine } from "@/lib/andon";
import { formatTime } from "@/lib/andon";

import { tx } from "@/lib/i18n";
export function KioskTile({ machine }: { machine: Machine }) {
  const status = machine.status;
  const bg =
    status === "running"
      ? "bg-[color:var(--status-running-soft)] border-[color:var(--status-running-border)]"
      : status === "down"
        ? "bg-[color:var(--status-down-soft)] border-[color:var(--status-down-border)]"
        : "bg-[color:var(--status-repair-soft)] border-[color:var(--status-repair-border)]";

  return (
    <div
      className={`relative rounded-xl border-2 p-3 sm:p-5 flex flex-col gap-2 sm:gap-3 ${bg} ${
        status === "down" ? "animate-andon-pulse" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-xl sm:text-2xl font-black tracking-wide uppercase">
          {machine.name}
        </h2>
        <StatusIcon status={status} />
      </div>

      <div className="flex-1 flex flex-col justify-center items-center text-center gap-1">
        <div
          className={`text-2xl sm:text-3xl font-black uppercase tracking-wider ${
            status === "running"
              ? "text-status-running"
              : status === "down"
                ? "text-status-down"
                : "text-status-repair"
          }`}
        >
          {status === "running" ? tx("Running") : status === "down" ? tx("Down") : status === "pm" ? tx("In PM") : tx("Under Repair")}
        </div>

        {status === "down" && (
          <div className="text-xs sm:text-sm text-muted-foreground">
            {tx("Since {0}", [formatTime(machine.breakdown_started_at)])}
          </div>
        )}
        {status === "under_repair" && (
          <div className="text-xs sm:text-sm text-muted-foreground space-y-0.5">
            <div className="text-foreground font-semibold">
              {machine.technician_names.join(", ")}
            </div>
            <div>{tx("Since")}{" "}{formatTime(machine.acknowledged_at)}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusIcon({ status }: { status: Machine["status"] }) {
  if (status === "running") return <CheckCircle2 className="size-6 sm:size-7 text-status-running" />;
  if (status === "down") return <AlertTriangle className="size-6 sm:size-7 text-status-down" />;
  return <Wrench className="size-6 sm:size-7 text-status-repair" />;
}
