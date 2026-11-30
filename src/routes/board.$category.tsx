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

const VALID: MachineCategory[] = ["shears", "stirrups", "benders", "double_benders", "crane", "other"];

export const Route = createFileRoute("/board/$category")({
  parseParams: (params) => {
    if (!VALID.includes(params.category as MachineCategory)) throw notFound();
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
      if (res.ok) setSyncState({ kind: "ok", text: `Synced ${new Date(res.syncedAt!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
      else setSyncState({ kind: "err", text: res.error });
    } catch (e) {
      setSyncState({ kind: "err", text: e instanceof Error ? e.message : "Sync failed" });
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
    <div className="min-h-screen flex flex-col p-3 gap-4 sm:p-6 sm:gap-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link to="/" title="Home" className="shrink-0 p-2 rounded-md hover:bg-secondary">
            <ArrowLeft className="size-5" />
          </Link>
          <h1 className="truncate text-2xl sm:text-3xl md:text-4xl font-black tracking-wider uppercase">
            {meta.boardTitle}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            onClick={runSync}
            disabled={syncState.kind === "syncing"}
            title="Sync to Google Sheets now"
            className="p-2 rounded-md hover:bg-secondary disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${syncState.kind === "syncing" ? "animate-spin" : ""}`} />
          </button>
          <Link to="/technicians" title="Technicians" className="p-2 rounded-md hover:bg-secondary">
            <Users className="size-4" />
          </Link>
          <Link to="/settings" title="Settings" className="p-2 rounded-md hover:bg-secondary">
            <Settings className="size-4" />
          </Link>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-muted-foreground sm:col-span-1 sm:w-auto">
          {machines && (
            <span>
              {machines.filter((m) => m.status === "running").length} running ·{" "}
              <span className="text-status-down font-semibold">
                {machines.filter((m) => m.status === "down").length} down
              </span>{" "}
              ·{" "}
              <span className="text-status-repair font-semibold">
                {machines.filter((m) => m.status === "under_repair").length} repair
              </span>
            </span>
          )}
          <span className={`text-xs ${syncState.kind === "err" ? "text-destructive" : "text-muted-foreground"}`}>
            {syncState.kind === "syncing" && "Syncing…"}
            {syncState.kind === "ok" && syncState.text}
            {syncState.kind === "err" && `Sync error: ${syncState.text}`}
          </span>
        </div>
      </header>

      {error && (
        <div className="text-sm text-destructive">Connection issue — retrying…</div>
      )}

      <div className={`flex-1 grid ${gridCols} gap-3 sm:gap-4 min-h-0`}>
        {machines?.map((m) => (
          <Tile key={m.id} machine={m} flashing={flashing.has(m.id)} />
        ))}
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
          {status === "running" ? "Running" : status === "down" ? "Down" : status === "pm" ? "In PM" : "Under Repair"}
        </div>

        {status === "down" && (
          <div className="text-xs sm:text-sm text-muted-foreground space-y-1">
            <div>Since {formatTime(machine.breakdown_started_at)}</div>
            {assignedNames.length > 0 && (
              <div className="text-foreground font-semibold">
                Assigned: {assignedNames.join(", ")}
              </div>
            )}
          </div>
        )}
        {status === "under_repair" && (
          <div className="text-xs sm:text-sm text-muted-foreground space-y-0.5">
            <div className="text-foreground font-semibold">{machine.technician_names.join(", ")}</div>
            <div>Since {formatTime(machine.acknowledged_at)}</div>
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

