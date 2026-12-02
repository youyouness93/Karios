import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, AlertTriangle, Wrench, RefreshCw, Settings, ArrowLeft, Users } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { categoryMeta, formatTime, type Machine, type MachineCategory } from "@/lib/andon";
import { useMachinesByCategory } from "@/hooks/use-machines";
import { syncToSheet } from "@/lib/sheets-sync.functions";
import { useSession, useMyRole } from "@/hooks/use-auth";
import { AssignTechniciansButton } from "@/components/admin/AssignTechniciansButton";
import { CancelDownButton } from "@/components/admin/CancelDownButton";
import { useQuery } from "@tanstack/react-query";
import { fetchTechnicians } from "@/lib/technicians";
import { Btn, PageHeader } from "@/components/erp/erp";
import { currentOrg } from "@/lib/current-org";


import { tx } from "@/lib/i18n";
export const Route = createFileRoute("/board/$category")({
  parseParams: (params) => {
    return { category: params.category as MachineCategory };
  },
  stringifyParams: ({ category }) => ({ category: String(category) }),
  head: ({ params }) => {
    const meta = categoryMeta(params.category);
    return {
      meta: [
        { title: meta.boardTitle },
        { name: "description", content: `Real-time status of all ${meta.label} machines.` },
      ],
    };
  },
  component: Board,
});

function Board() {
  const { category } = Route.useParams();
  const meta = categoryMeta(category);
  const { data: machines, error } = useMachinesByCategory(category);
  const [flashing, setFlashing] = useState<Set<number>>(new Set());
  const prevStatusRef = useRef<Map<number, string>>(new Map());
  const sync = useServerFn(syncToSheet);
  const [syncState, setSyncState] = useState<{ kind: "idle" | "ok" | "err" | "syncing"; text?: string }>({ kind: "idle" });
  const lastSyncTriggerRef = useRef(0);

  const runSync = async () => {
    setSyncState({ kind: "syncing" });
    try {
      const res = await sync();
      if (res.ok) setSyncState({ kind: "ok", text: tx("Synced {0}", [new Date(res.syncedAt!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })]) });
      else setSyncState({ kind: "err", text: res.error });
    } catch (e) {
      setSyncState({ kind: "err", text: e instanceof Error ? e.message : tx("Sync failed") });
    }
  };

  useEffect(() => {
    if (!machines) return;
    const now = Date.now();
    if (now - lastSyncTriggerRef.current < 1000) return;
    lastSyncTriggerRef.current = now;
    const t = setTimeout(() => { runSync(); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machines]);

  useEffect(() => {
    if (!machines) return;
    const prev = prevStatusRef.current;
    const newlyDown: number[] = [];
    machines.forEach((m) => {
      const before = prev.get(m.id);
      if (before && before !== "down" && m.status === "down") newlyDown.push(m.id);
      prev.set(m.id, m.status);
    });
    if (newlyDown.length) {
      setFlashing((s) => {
        const next = new Set(s);
        newlyDown.forEach((id) => next.add(id));
        return next;
      });
      setTimeout(() => {
        setFlashing((s) => {
          const next = new Set(s);
          newlyDown.forEach((id) => next.delete(id));
          return next;
        });
      }, 1600);
    }
  }, [machines]);

  const count = machines?.length ?? 0;
  const gridCols = count <= 6
    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2"
    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-3";

  return (
    <div className="flex min-h-[calc(100vh-48px)] flex-col">
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? tx("Karios") }, { label: tx("Supervision") }, { label: tx("Cockpit"), to: "/app" }, { label: meta.label }]}
        title={meta.boardTitle}
        sub={
          machines ? (
            <span>
              {tx("{0} running ·", [machines.filter((m) => m.status === "running").length])}
              <span className="font-semibold text-status-down">{machines.filter((m) => m.status === "down").length}{" "}{tx("down")}</span> ·{" "}
              <span className="font-semibold text-status-repair">{machines.filter((m) => m.status === "under_repair").length}{" "}{tx("under repair")}</span>
            </span>
          ) : undefined
        }
        toolbar={
          syncState.kind === "err" && /not configured/i.test(syncState.text ?? "") ? undefined : (
            <Btn onClick={runSync} busy={syncState.kind === "syncing"} title={tx("Sync to Google Sheets now")}>
              <RefreshCw /> {syncState.kind === "ok" ? syncState.text : syncState.kind === "err" ? tx("Sync failed") : tx("Sync sheet")}
            </Btn>
          )
        }
      />
      <div className="flex flex-1 flex-col gap-4 p-4 sm:px-5">

      {error && (
        <div className="text-sm text-destructive">{tx("Connection issue — retrying…")}</div>
      )}

      <div className={`flex-1 grid ${gridCols} gap-3 sm:gap-4 min-h-0`}>
        {machines?.map((m) => (
          <Tile key={m.id} machine={m} flashing={flashing.has(m.id)} />
        ))}
      </div>
      </div>
    </div>
  );
}

function Tile({ machine, flashing }: { machine: Machine; flashing: boolean }) {
  const status = machine.status;
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  const isAdmin = role?.role === "admin";
  const { data: techs } = useQuery({
    queryKey: ["tile-techs"],
    queryFn: fetchTechnicians,
    staleTime: 60_000,
    enabled: isAdmin && (machine.assigned_technician_ids?.length ?? 0) > 0,
  });
  const assignedNames =
    (machine.assigned_technician_ids ?? [])
      .map((id) => (techs ?? []).find((t) => t.id === id)?.name)
      .filter(Boolean) as string[];
  const bg =
    status === "running"
      ? "bg-status-running/15 border-status-running/40"
      : status === "down"
        ? "bg-status-down/20 border-status-down"
        : "bg-status-repair/20 border-status-repair";

  return (
    <div
      className={`relative rounded-xl border-2 p-3 sm:p-5 flex flex-col gap-2 sm:gap-3 ${bg} ${
        status === "down" ? "animate-andon-pulse" : ""
      } ${flashing ? "animate-andon-flash" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-xl sm:text-2xl font-black tracking-wide uppercase">{machine.name}</h2>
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
          <div className="text-xs sm:text-sm text-muted-foreground space-y-1">
            <div>{tx("Since")}{" "}{formatTime(machine.breakdown_started_at)}</div>
            {assignedNames.length > 0 && (
              <div className="text-foreground font-semibold">
                {tx("Assigned: {0}", [assignedNames.join(", ")])}
              </div>
            )}
          </div>
        )}
        {status === "under_repair" && (
          <div className="text-xs sm:text-sm text-muted-foreground space-y-0.5">
            <div className="text-foreground font-semibold">{machine.technician_names.join(", ")}</div>
            <div>{tx("Since")}{" "}{formatTime(machine.acknowledged_at)}</div>
          </div>
        )}
      </div>
      {isAdmin && status === "down" && (
        <div className="flex flex-wrap justify-center gap-2">
          <AssignTechniciansButton machine={machine} />
          <CancelDownButton machine={machine} />
        </div>
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: Machine["status"] }) {
  if (status === "running") return <CheckCircle2 className="size-6 sm:size-7 text-status-running" />;
  if (status === "down") return <AlertTriangle className="size-6 sm:size-7 text-status-down" />;
  return <Wrench className="size-6 sm:size-7 text-status-repair" />;
}

