import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Lock, Wrench, ArrowLeft, ChevronDown, X, Power, Volume2, Droplet, Flame, HelpCircle } from "lucide-react";
import {
  getStationByCode,
  verifyStationPinFn,
  listStationMachines,
  stationDeclareBreakdown,
  stationAcknowledge,
  stationCloseRepair,
  listStationTechnicians,
} from "@/lib/stations.functions";
import { syncToSheet } from "@/lib/sheets-sync.functions";
import { stationGetMachinePm, stationStartPm, stationClosePm } from "@/lib/pm.functions";
import { PmPanel } from "@/components/pm/PmPanel";
import { OPERATOR_SYMPTOMS, PROBLEM_TYPES, CLOSURE_CHECKLIST, symptomToProblemType, symptomLabel, getMachineAreas, formatTime, type Machine } from "@/lib/andon";

export const Route = createFileRoute("/station/$code")({
  head: ({ params }) => ({ meta: [{ title: `Station ${params.code} — Andon` }] }),
  loader: async ({ params }) => {
    const s = await getStationByCode({ data: { code: params.code } });
    if (!s) throw notFound();
    return { station: s };
  },
  component: StationPage,
  notFoundComponent: () => (
    <div className="min-h-screen flex items-center justify-center text-center p-6">
      <div>
        <h1 className="text-2xl font-black uppercase tracking-widest">Station not found</h1>
        <Link to="/" className="text-primary underline mt-4 inline-block">Home</Link>
      </div>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center text-center p-6 text-destructive">
      {error instanceof Error ? error.message : String(error)}
    </div>
  ),
});

import { rememberStation, forgetStation, stationPinKey as pinKey } from "@/lib/station-memory";

function StationPage() {
  const { station } = Route.useLoaderData() as { station: { id: string; code: string; name: string } };
  const [pin, setPin] = useState<string | null>(null);

  useEffect(() => {
    try { setPin(localStorage.getItem(pinKey(station.id))); } catch { setPin(null); }
  }, [station.id]);

  useEffect(() => {
    // Keep this device pinned to its station (survives browser restarts)
    try {
      const saved = localStorage.getItem(pinKey(station.id));
      if (saved) rememberStation(station, saved);
    } catch { /* ignore */ }
  }, [station]);

  function onUnlock(p: string) {
    rememberStation(station, p);
    setPin(p);
  }
  function lock() {
    forgetStation(station.id);
    setPin(null);
  }

  if (pin === null) return <PinScreen station={station} onUnlock={onUnlock} />;
  return <Board station={station} pin={pin} onLock={lock} />;
}

function PinScreen({ station, onUnlock }: { station: { id: string; code: string; name: string }; onUnlock: (p: string) => void }) {
  const verify = useServerFn(verifyStationPinFn);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await verify({ data: { stationId: station.id, pin } });
      if (r.ok) onUnlock(pin);
      else { setErr("Wrong PIN"); setPin(""); }
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <form onSubmit={submit} className="flex flex-col items-center gap-5 w-full max-w-xs">
        <Link to="/" className="text-xs text-muted-foreground hover:underline self-start">← Home</Link>
        <div className="text-center">
          <div className="text-xs text-muted-foreground uppercase tracking-widest">Station</div>
          <h1 className="text-3xl font-black uppercase tracking-widest">{station.code}</h1>
          <p className="text-sm text-muted-foreground mt-1">{station.name}</p>
        </div>
        <input
          autoFocus inputMode="numeric" pattern="[0-9]*" maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className="w-full text-center text-3xl font-mono tracking-[0.5em] tabular-nums bg-secondary border-2 border-border rounded-lg py-3"
          placeholder="••••"
        />
        {err && <p className="text-sm text-destructive">{err}</p>}
        <button type="submit" disabled={busy || pin.length < 4}
          className="w-full rounded-md bg-primary text-primary-foreground font-bold py-2.5 disabled:opacity-50">
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
    </div>
  );
}

function Board({ station, pin, onLock }: { station: { id: string; code: string; name: string }; pin: string; onLock: () => void }) {
  const listFn = useServerFn(listStationMachines);
  const qc = useQueryClient();
  const key = ["station-machines", station.id];
  const { data: machines, error } = useQuery({
    queryKey: key,
    queryFn: () => listFn({ data: { stationId: station.id, pin } }) as Promise<Machine[]>,
    refetchInterval: 10_000,
  });

  useEffect(() => {
    if (error && String((error as Error).message).toLowerCase().includes("wrong pin")) onLock();
  }, [error, onLock]);

  const invalidate = () => qc.invalidateQueries({ queryKey: key });

  return (
    <div className="min-h-screen flex flex-col p-3 gap-4 sm:p-6 sm:gap-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground uppercase tracking-widest">Station {station.code}</div>
          <h1 className="text-xl sm:text-3xl font-black uppercase tracking-wider truncate">{station.name}</h1>
        </div>
        <button onClick={onLock} title="Lock station" className="p-2 rounded-md hover:bg-secondary">
          <Lock className="size-4" />
        </button>
      </header>

      {error && !String((error as Error).message).toLowerCase().includes("wrong pin") && (
        <div className="text-sm text-destructive">{(error as Error).message}</div>
      )}

      {machines && machines.length === 0 && (
        <div className="text-sm text-muted-foreground text-center py-16">
          No machines assigned to this station yet. Ask an admin to add some in Settings.
        </div>
      )}

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {machines?.map((m) => (
          <StationTile key={m.id} station={station} pin={pin} machine={m} onChanged={invalidate} />
        ))}
      </div>
    </div>
  );
}

type Mode = null | "declare" | "ack" | "close";

function StationTile({ station, pin, machine, onChanged }: {
  station: { id: string; code: string; name: string };
  pin: string;
  machine: Machine;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const status = machine.status;
  const bg =
    status === "running" ? "bg-status-running/15 border-status-running/40" :
    status === "down" ? "bg-status-down/20 border-status-down" :
    status === "pm" ? "bg-status-pm/15 border-status-pm" :
    "bg-status-repair/20 border-status-repair";

  return (
    <div className={`relative rounded-xl border-2 p-4 sm:p-5 flex flex-col gap-3 ${bg} ${status === "down" ? "animate-andon-pulse" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-xl sm:text-2xl font-black tracking-wide uppercase">{machine.name}</h2>
        {status === "running" && <CheckCircle2 className="size-6 text-status-running" />}
        {status === "down" && <AlertTriangle className="size-6 text-status-down" />}
        {status === "under_repair" && <Wrench className="size-6 text-status-repair" />}
      </div>
      {machine.machine_type && <div className="text-xs text-muted-foreground uppercase tracking-wider">{machine.machine_type}</div>}

      <div className="flex-1 flex flex-col justify-center items-center text-center gap-1">
        <div className={`text-2xl sm:text-3xl font-black uppercase tracking-wider ${
          status === "running" ? "text-status-running" : status === "down" ? "text-status-down" : "text-status-repair"}`}>
          {status === "running" ? "Running" : status === "down" ? "Down" : status === "pm" ? "In PM" : "Under Repair"}
        </div>
        {status === "down" && (
          <div className="text-xs text-muted-foreground">Since {formatTime(machine.breakdown_started_at)}</div>
        )}
        {status === "under_repair" && (
          <div className="text-xs text-muted-foreground space-y-0.5">
            <div className="text-foreground font-semibold">{machine.technician_names.join(", ")}</div>
            <div>Since {formatTime(machine.acknowledged_at)}</div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {status === "running" && (
          <button onClick={() => setMode("declare")} className="rounded-md bg-status-down text-white font-bold px-4 py-2">
            Declare breakdown
          </button>
        )}
        {status === "down" && (
          <button onClick={() => setMode("ack")} className="rounded-md bg-status-repair text-black font-bold px-4 py-2">
            Acknowledge
          </button>
        )}
        {status === "under_repair" && (
          <button onClick={() => setMode("close")} className="rounded-md bg-status-running text-white font-bold px-4 py-2">
            Close repair
          </button>
        )}
      </div>

      <StationPmSlot station={station} pin={pin} machine={machine} onChanged={onChanged} />

      {mode === "declare" && <DeclareModal station={station} pin={pin} machine={machine} onClose={() => setMode(null)} onDone={() => { setMode(null); onChanged(); }} />}
      {mode === "ack" && <AckModal station={station} pin={pin} machine={machine} onClose={() => setMode(null)} onDone={() => { setMode(null); onChanged(); }} />}
      {mode === "close" && <CloseModal station={station} pin={pin} machine={machine} onClose={() => setMode(null)} onDone={() => { setMode(null); onChanged(); }} />}
    </div>
  );
}

function StationPmSlot({ station, pin, machine, onChanged }: { station: { id: string }; pin: string; machine: Machine; onChanged: () => void }) {
  const getFn = useServerFn(stationGetMachinePm);
  const startFn = useServerFn(stationStartPm);
  const closeFn = useServerFn(stationClosePm);
  const listTechs = useServerFn(listStationTechnicians);
  const { data: techs } = useQuery({
    queryKey: ["station-techs", station.id],
    queryFn: () => listTechs({ data: { stationId: station.id, pin } }),
    staleTime: 60_000,
  });
  const auth = { stationId: station.id, pin, machineId: machine.id };
  return (
    <PmPanel
      compact
      machine={machine}
      techNames={(techs ?? []).map((t: { name: string }) => t.name)}
      onChanged={onChanged}
      api={{
        key: ["pm", "station", station.id, machine.id],
        get: () => getFn({ data: auth }),
        start: (pmId, technicianNames) => startFn({ data: { ...auth, pmId, technicianNames } }),
        close: (pmId, closureNotes) => closeFn({ data: { ...auth, pmId, closureNotes } }),
      }}
    />
  );
}

const SYMPTOM_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  wont_start: Power, noise: Volume2, leak: Droplet, smoke: Flame, alarm: AlertTriangle, jammed: Lock, other: HelpCircle,
};

const BTN_PRIMARY = "py-4 sm:py-5 rounded-2xl text-lg sm:text-2xl font-black uppercase tracking-wider disabled:opacity-50";
const BTN_SECONDARY = "py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider flex items-center justify-center gap-2";

function ModalShell({ onClose, borderClass, children }: { onClose: () => void; borderClass: string; children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl sm:rounded-3xl border-2 ${borderClass} bg-card text-card-foreground p-5 sm:p-8 shadow-2xl my-auto`}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function ModalHeader({ kicker, name, sub }: { kicker: string; name: string; sub?: React.ReactNode }) {
  return (
    <div className="text-center space-y-2">
      <div className="text-lg sm:text-2xl text-muted-foreground">{kicker}</div>
      <div className="text-2xl sm:text-4xl font-black tracking-wider uppercase">{name}</div>
      {sub && <div className="text-xs sm:text-sm text-muted-foreground">{sub}</div>}
    </div>
  );
}

function OperatorReportedBanner({ machine, accent }: { machine: Machine; accent: "repair" | "running" }) {
  const sLabel = symptomLabel(machine.reported_symptom);
  if (!machine.reported_area && !sLabel) return null;
  const Icon = machine.reported_symptom ? (SYMPTOM_ICONS[machine.reported_symptom] ?? HelpCircle) : HelpCircle;
  const cls = accent === "repair" ? "border-status-repair/50 bg-status-repair/10" : "border-status-running/50 bg-status-running/10";
  return (
    <div className={`rounded-xl border ${cls} p-3 sm:p-4 flex items-start gap-3`}>
      <Icon className="size-6 sm:size-7 shrink-0 mt-0.5" />
      <div className="space-y-1 min-w-0">
        <div className="text-[10px] sm:text-xs uppercase tracking-wider text-muted-foreground font-bold">Operator reported</div>
        {machine.reported_area && <div className="text-sm sm:text-base"><span className="text-muted-foreground">Area:</span> <span className="font-semibold">{machine.reported_area}</span></div>}
        {sLabel && <div className="text-sm sm:text-base"><span className="text-muted-foreground">Symptom:</span> <span className="font-semibold">{sLabel}</span></div>}
      </div>
    </div>
  );
}

function DeclareModal({ station, pin, machine, onClose, onDone }: { station: { id: string }; pin: string; machine: Machine; onClose: () => void; onDone: () => void }) {
  const fn = useServerFn(stationDeclareBreakdown);
  const areaOptions = getMachineAreas(machine);
  const [step, setStep] = useState<"area" | "symptom">(areaOptions ? "area" : "symptom");
  const [area, setArea] = useState("");
  const [symptom, setSymptom] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(skipDetails?: boolean) {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      await fn({ data: { stationId: station.id, pin, machineId: machine.id, area: skipDetails ? null : area || null, symptom: skipDetails ? null : symptom || null } });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const skip = (
    <button type="button" onClick={() => submit(true)} disabled={busy}
      className="w-full text-xs sm:text-sm text-muted-foreground underline hover:text-foreground disabled:opacity-50">
      Skip & declare without details (emergency)
    </button>
  );
  const choice = (selected: boolean, dim = false) =>
    selected ? "bg-status-down text-status-down-foreground ring-2 ring-status-down"
      : `${dim ? "bg-secondary/60" : "bg-secondary"} text-secondary-foreground hover:bg-accent`;

  if (step === "area" && areaOptions) {
    return (
      <ModalShell onClose={onClose} borderClass="border-status-down">
        <div className="space-y-5 sm:space-y-6">
          <ModalHeader kicker="Where on the machine?" name={machine.name} sub="Tap the area where you saw the problem." />
          <div className="grid grid-cols-2 gap-2 sm:gap-3 max-h-[50vh] overflow-y-auto pr-1">
            {[...areaOptions, "Not sure"].map((a) => (
              <button key={a} type="button" onClick={() => setArea(a)}
                className={`min-h-[64px] rounded-xl px-3 py-3 text-sm sm:text-base font-bold text-left transition active:scale-95 ${choice(area === a, a === "Not sure")}`}>
                {a}
              </button>
            ))}
          </div>
          {err && <div className="text-sm text-destructive text-center">{err}</div>}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <button type="button" onClick={() => setStep("symptom")} disabled={!area} className={`${BTN_PRIMARY} bg-status-down text-status-down-foreground`}>Next</button>
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
          </div>
          {skip}
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell onClose={onClose} borderClass="border-status-down">
      <div className="space-y-5 sm:space-y-6">
        <ModalHeader kicker="What's happening?" name={machine.name}
          sub={area ? <>Area: <span className="text-foreground font-semibold">{area}</span></> : undefined} />
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {OPERATOR_SYMPTOMS.map((s) => {
            const Icon = SYMPTOM_ICONS[s.code] ?? HelpCircle;
            return (
              <button key={s.code} type="button" onClick={() => setSymptom(s.code)}
                className={`min-h-[88px] rounded-xl px-3 py-3 flex flex-col items-center justify-center gap-1 text-center text-xs sm:text-sm font-bold transition active:scale-95 ${choice(symptom === s.code)}`}>
                <Icon className="size-7 sm:size-8" />
                <span className="leading-tight">{s.label}</span>
              </button>
            );
          })}
        </div>
        {err && <div className="text-sm text-destructive text-center">{err}</div>}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <button type="button" onClick={() => submit()} disabled={busy} className={`${BTN_PRIMARY} bg-status-down text-status-down-foreground`}>{busy ? "…" : "Declare"}</button>
          <button type="button" onClick={() => (areaOptions ? setStep("area") : onClose())} disabled={busy} className={BTN_SECONDARY}>
            {areaOptions ? (<><ArrowLeft className="size-5" /> Back</>) : "Cancel"}
          </button>
        </div>
        {skip}
      </div>
    </ModalShell>
  );
}

function AckModal({ station, pin, machine, onClose, onDone }: { station: { id: string }; pin: string; machine: Machine; onClose: () => void; onDone: () => void }) {
  const fn = useServerFn(stationAcknowledge);
  const listTechs = useServerFn(listStationTechnicians);
  const { data: techs } = useQuery({
    queryKey: ["station-techs", station.id],
    queryFn: () => listTechs({ data: { stationId: station.id, pin } }),
  });
  const names = (techs ?? []).map((t) => t.name);
  const [slots, setSlots] = useState<string[]>(["", "", ""]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const selected = slots.map((s) => s.trim()).filter(Boolean);
    if (selected.length === 0 || busy) return;
    setBusy(true); setErr(null);
    try {
      await fn({ data: { stationId: station.id, pin, machineId: machine.id, technicianNames: selected } });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <ModalShell onClose={onClose} borderClass="border-status-repair">
      <form onSubmit={submit} className="space-y-5 sm:space-y-6">
        <ModalHeader kicker="Acknowledge breakdown" name={machine.name} sub={`DOWN since ${formatTime(machine.breakdown_started_at)}`} />
        <OperatorReportedBanner machine={machine} accent="repair" />
        <div className="space-y-3">
          {slots.map((value, i) => {
            const others = slots.filter((_, j) => j !== i).filter(Boolean);
            return (
              <div key={i} className="space-y-1">
                <label className="text-sm font-semibold text-muted-foreground">
                  Technician {i + 1} {i === 0 ? <span className="text-destructive">*</span> : <span>(optional)</span>}
                </label>
                <div className="relative">
                  <select autoFocus={i === 0} value={value}
                    onChange={(e) => setSlots((p) => p.map((s, j) => (j === i ? e.target.value : s)))}
                    className="w-full appearance-none rounded-xl bg-secondary text-foreground px-4 py-3 pr-16 text-lg sm:px-5 sm:py-4 sm:pr-20 sm:text-2xl outline-none focus:ring-2 focus:ring-status-repair">
                    <option value="">{i === 0 ? "Select technician…" : "— none —"}</option>
                    {names.map((n) => <option key={n} value={n} disabled={others.includes(n)}>{n}</option>)}
                  </select>
                  {value && (
                    <button type="button" onClick={() => setSlots((p) => p.map((s, j) => (j === i ? "" : s)))}
                      className="absolute right-10 sm:right-12 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-accent" title="Clear">
                      <X className="size-5 text-muted-foreground" />
                    </button>
                  )}
                  <ChevronDown className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 size-5 sm:size-6 text-muted-foreground pointer-events-none" />
                </div>
              </div>
            );
          })}
        </div>
        {err && <div className="text-sm text-destructive">{err}</div>}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <button type="submit" disabled={!slots.some((s) => s.trim()) || busy} className={`${BTN_PRIMARY} bg-status-repair text-status-repair-foreground`}>{busy ? "…" : "Confirm"}</button>
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        </div>
      </form>
    </ModalShell>
  );
}

function CloseModal({ station, pin, machine, onClose, onDone }: { station: { id: string }; pin: string; machine: Machine; onClose: () => void; onDone: () => void }) {
  const fn = useServerFn(stationCloseRepair);
  const sync = useServerFn(syncToSheet);
  const areaOptions = getMachineAreas(machine);
  const requiresExtras = areaOptions !== null;
  const [description, setDescription] = useState("");
  const [problemType, setProblemType] = useState(symptomToProblemType(machine.reported_symptom) ?? "");
  const [machineArea, setMachineArea] = useState(machine.reported_area ?? "");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [closureNotes, setClosureNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [woId, setWoId] = useState<number | null>(null);
  const [done, setDone] = useState(false);

  const canSubmit = !!description.trim() && (!requiresExtras || (!!machineArea && !!problemType)) && CLOSURE_CHECKLIST.every((c) => checks[c]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true); setErr(null);
    try {
      const res = await fn({ data: {
        stationId: station.id, pin, machineId: machine.id,
        description: description.trim(),
        problemType: requiresExtras ? problemType : null,
        machineArea: requiresExtras ? machineArea : null,
        closureNotes: closureNotes.trim() || null,
      } });
      sync().catch(() => {});
      setWoId(res.workOrderId ?? null);
      setDone(true);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  if (done) {
    return (
      <ModalShell onClose={onDone} borderClass="border-status-running">
        <div className="text-center space-y-5 sm:space-y-6">
          <div className="space-y-2">
            <CheckCircle2 className="mx-auto size-12 sm:size-14 text-status-running" />
            <div className="text-2xl sm:text-3xl font-black tracking-wider uppercase">Repair Closed</div>
            {woId !== null ? (
              <>
                <div className="text-base sm:text-lg text-muted-foreground">Work order created in MaintainX</div>
                <div className="text-3xl sm:text-4xl font-black text-foreground">WO #{woId}</div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">Repair saved. MaintainX work order could not be created.</div>
            )}
          </div>
          {woId !== null && <div className="text-sm sm:text-base text-muted-foreground">Open the work order to add photos directly in MaintainX.</div>}
          <div className={`grid grid-cols-1 ${woId !== null ? "sm:grid-cols-2" : ""} gap-3 sm:gap-4`}>
            {woId !== null && (
              <a href={`https://app.getmaintainx.com/workorders/${woId}`} target="_blank" rel="noopener noreferrer"
                className={`${BTN_PRIMARY} bg-status-running text-status-running-foreground text-center`}>Open in MaintainX</a>
            )}
            <button type="button" onClick={onDone} className={BTN_SECONDARY}>Done</button>
          </div>
        </div>
      </ModalShell>
    );
  }

  const techList = (machine.technician_names ?? []).join(", ");
  const selectCls = "w-full appearance-none rounded-xl bg-secondary text-foreground px-3 py-3 pr-10 text-base sm:text-lg outline-none focus:ring-2 focus:ring-status-running";

  return (
    <ModalShell onClose={onClose} borderClass="border-status-running">
      <form onSubmit={submit} className="space-y-5 sm:space-y-6">
        <ModalHeader kicker="Close repair" name={machine.name}
          sub={<>{machine.technician_names.length > 1 ? "Technicians" : "Technician"}: <span className="text-foreground font-semibold">{techList}</span>{" · "}Since {formatTime(machine.acknowledged_at)}</>} />
        <OperatorReportedBanner machine={machine} accent="running" />
        {requiresExtras && areaOptions && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-1">
              <label className="text-sm font-semibold text-muted-foreground">Machine area <span className="text-destructive">*</span></label>
              <div className="relative">
                <select value={machineArea} onChange={(e) => setMachineArea(e.target.value)} className={selectCls}>
                  <option value="">Select area…</option>
                  {areaOptions.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-semibold text-muted-foreground">Problem type <span className="text-destructive">*</span></label>
              <div className="relative">
                <select value={problemType} onChange={(e) => setProblemType(e.target.value)} className={selectCls}>
                  <option value="">Select type…</option>
                  {PROBLEM_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
              </div>
            </div>
          </div>
        )}
        <div className="space-y-2">
          <label className="text-base sm:text-lg font-semibold">What was done</label>
          <textarea autoFocus value={description} onChange={(e) => setDescription(e.target.value.slice(0, 500))}
            placeholder="Describe the repair work done…" rows={5}
            className="w-full rounded-xl bg-secondary text-foreground px-4 py-3 text-base sm:text-lg sm:px-5 sm:py-4 outline-none focus:ring-2 focus:ring-status-running resize-none" />
          <div className="text-xs text-muted-foreground text-right">{description.length}/500</div>
        </div>
        <div className="space-y-3 rounded-xl border border-border bg-secondary/40 p-3 sm:p-4">
          <div className="text-base sm:text-lg font-bold uppercase tracking-wider">Final checklist</div>
          <div className="space-y-2">
            {CLOSURE_CHECKLIST.map((item) => (
              <label key={item} className="flex items-center gap-3 cursor-pointer select-none">
                <input type="checkbox" checked={!!checks[item]} onChange={(e) => setChecks((p) => ({ ...p, [item]: e.target.checked }))}
                  className="size-5 sm:size-6 accent-status-running cursor-pointer shrink-0" />
                <span className="text-base sm:text-lg">{item}</span>
              </label>
            ))}
          </div>
          <div className="space-y-1 pt-2">
            <label className="text-sm font-semibold text-muted-foreground">Notes / Observations <span className="text-xs">(optional)</span></label>
            <textarea value={closureNotes} onChange={(e) => setClosureNotes(e.target.value.slice(0, 500))} placeholder="Any remarks…" rows={3}
              className="w-full rounded-xl bg-background text-foreground px-3 py-2 sm:px-4 sm:py-3 text-sm sm:text-base outline-none focus:ring-2 focus:ring-status-running resize-none" />
            <div className="text-xs text-muted-foreground text-right">{closureNotes.length}/500</div>
          </div>
        </div>
        {err && <div className="text-sm text-destructive">{err}</div>}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <button type="submit" disabled={!canSubmit || busy} className={`${BTN_PRIMARY} bg-status-running text-status-running-foreground`}>{busy ? "…" : "Close"}</button>
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        </div>
      </form>
    </ModalShell>
  );
}
