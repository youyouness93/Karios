import { createFileRoute, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Wrench,
  ChevronDown,
  X,
  Power,
  Volume2,
  Droplet,
  Flame,
  Lock,
  HelpCircle,
  ArrowLeft,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMachinePm, startPm, closePm } from "@/lib/pm.functions";
import { PmPanel } from "@/components/pm/PmPanel";
import { fetchTechnicians } from "@/lib/technicians";

import {
  acknowledgeBreakdown,
  closeRepair,
  declareBreakdown,
  formatTime,
  updateTechnicians,
  MAX_TECHNICIANS,
  getMachineAreas,
  PROBLEM_TYPES,
  CLOSURE_CHECKLIST,
  OPERATOR_SYMPTOMS,
  symptomLabel,
  symptomToProblemType,
  type Machine,
} from "@/lib/andon";
import { useMachine } from "@/hooks/use-machines";
import { useActiveTechnicianNames } from "@/hooks/use-technicians";
import { syncToSheet } from "@/lib/sheets-sync.functions";
import { WorkOrderEditor } from "@/components/wo/WorkOrderForms";
import { MachineRecord } from "@/components/machine/MachineRecord";
import { notifyAdminsMachineDown } from "@/lib/push.functions";
import { notifyTechnicianMachineDown } from "@/lib/tech-notify.functions";
import { CancelDownButton } from "@/components/admin/CancelDownButton";
import { MachinePreferredTechs } from "@/components/admin/MachinePreferredTechs";
import { useSession, useMyRole } from "@/hooks/use-auth";

import { tx } from "@/lib/i18n";
const SYMPTOM_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  wont_start: Power,
  noise: Volume2,
  leak: Droplet,
  smoke: Flame,
  alarm: AlertTriangle,
  jammed: Lock,
  other: HelpCircle,
};


export const Route = createFileRoute("/machine/$id")({
  parseParams: (params) => {
    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) throw notFound();
    return { id };
  },
  stringifyParams: ({ id }) => ({ id: String(id) }),
  head: ({ params }) => ({
    meta: [
      { title: tx("Machine {0} — Karios", [params.id]) },
      { name: "description", content: `Operator panel for machine ${params.id}.` },
    ],
  }),
  component: MachinePage,
});

function MachinePage() {
  const { id } = Route.useParams();
  const { data: machine, error } = useMachine(id);

  if (!machine && !error) {
    return <FullscreenCenter><div className="text-muted-foreground">{tx("Loading…")}</div></FullscreenCenter>;
  }
  if (!machine) {
    return (
      <FullscreenCenter>
        <div className="text-destructive">{tx("Connection issue – please notify maintenance directly")}</div>
      </FullscreenCenter>
    );
  }

  return <MachineRoleSwitch machine={machine} />;
}

/** Admins get the ERP record; machine terminals and others get the operator panel. */
function MachineRoleSwitch({ machine }: { machine: Machine }) {
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  if (role === undefined) return <FullscreenCenter><div className="text-muted-foreground">{tx("Loading…")}</div></FullscreenCenter>;
  if (role?.role === "admin") return <MachineRecord machine={machine} operatorPanel={<MachineView machine={machine} />} />;
  return (
    <div className="theme-dark min-h-screen bg-background text-foreground">
      <MachineView machine={machine} />
    </div>
  );
}

function FullscreenCenter({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex items-center justify-center p-8">{children}</div>;
}

function AdminCancelSlot({ machine }: { machine: Machine }) {
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  if (role?.role !== "admin") return null;
  return <CancelDownButton machine={machine} variant="large" />;
}

function AdminPreferredTechsSlot({ machineId }: { machineId: number }) {
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  if (role?.role !== "admin") return null;
  return <MachinePreferredTechs machineId={machineId} />;
}

function MachinePmSlot({ machine }: { machine: Machine }) {
  const getFn = useServerFn(getMachinePm);
  const startFn = useServerFn(startPm);
  const closeFn = useServerFn(closePm);
  const { data: names } = useActiveTechnicianNames();
  const qc = useQueryClient();
  return (
    <PmPanel
      machine={machine}
      techNames={names ?? []}
      onChanged={() => qc.invalidateQueries({ queryKey: ["machines"] })}
      api={{
        key: ["pm", "machine", machine.id],
        get: () => getFn({ data: { machineId: machine.id } }),
        start: (pmId, technicianNames) => startFn({ data: { pmId, machineId: machine.id, technicianNames } }),
        close: (pmId, closureNotes) => closeFn({ data: { pmId, machineId: machine.id, closureNotes } }),
      }}
    />
  );
}

function SignOutButton() {
  return (
    <button
      onClick={async () => {
        const { supabase } = await import("@/integrations/supabase/client");
        await supabase.auth.signOut();
        window.location.replace("/auth");
      }}
      className="machine-signout absolute top-3 right-3 text-xs rounded-md border border-border bg-card/80 backdrop-blur px-3 py-1.5 text-muted-foreground hover:bg-accent"
    >
      {tx("Sign out")}
    </button>
  );
}

type ModalKind = null | "declare-area" | "declare-symptom" | "ack" | "close" | "edit" | "workorder";


function MachineView({ machine }: { machine: Machine }) {
  const [modal, setModal] = useState<ModalKind>(null);
  const [submitting, setSubmitting] = useState(false);
  const [netError, setNetError] = useState<string | null>(null);
  const [techSlots, setTechSlots] = useState<string[]>(["", "", ""]);
  const [repairDesc, setRepairDesc] = useState("");
  const [machineArea, setMachineArea] = useState("");
  const [problemType, setProblemType] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [closureNotes, setClosureNotes] = useState("");
  const [closedRepairId, setClosedRepairId] = useState<string | null>(null);
  const [followUp, setFollowUp] = useState(false);
  const session = useSession();
  const { data: myRole } = useMyRole(session ?? null);
  const isAdminUser = myRole?.role === "admin";
  // Operator-reported info captured at "Declare Breakdown" time.
  const [declareArea, setDeclareArea] = useState<string>("");
  const [declareSymptom, setDeclareSymptom] = useState<string>("");

  const areaOptions = getMachineAreas(machine);
  const requiresExtras = areaOptions !== null;

  function openDeclare() {
    setDeclareArea("");
    setDeclareSymptom("");
    setNetError(null);
    // Skip area step for machines without a known area list.
    setModal(areaOptions ? "declare-area" : "declare-symptom");
  }
  const { data: allTechs } = useQuery({
    queryKey: ["machine-techs"],
    queryFn: fetchTechnicians,
    staleTime: 60_000,
  });
  const assignedNames = useMemo(
    () =>
      (machine.assigned_technician_ids ?? [])
        .map((id) => (allTechs ?? []).find((t) => t.id === id)?.name)
        .filter(Boolean) as string[],
    [machine.assigned_technician_ids, allTechs],
  );

  function openAck() {
    const pre = assignedNames.slice(0, 3);
    setTechSlots([pre[0] ?? "", pre[1] ?? "", pre[2] ?? ""]);
    setNetError(null);
    setModal("ack");
  }
  function openEdit() {
    const cur = machine.technician_names ?? [];
    setTechSlots([cur[0] ?? "", cur[1] ?? "", cur[2] ?? ""]);
    setNetError(null);
    setModal("edit");
  }
  function openClose() {
    // Pre-fill close form with operator-reported info (technician can override).
    setMachineArea(machine.reported_area ?? "");
    setProblemType(symptomToProblemType(machine.reported_symptom) ?? "");
    setRepairDesc("");
    setChecks({});
    setClosureNotes("");
    setNetError(null);
    setModal("close");
  }
  function closeModal() {
    setModal(null);
    setTechSlots(["", "", ""]);
    setRepairDesc("");
    setMachineArea("");
    setProblemType("");
    setChecks({});
    setClosureNotes("");
    setDeclareArea("");
    setDeclareSymptom("");
    setNetError(null);
  }

  const sync = useServerFn(syncToSheet);
  const fireSync = () => { sync().catch((e) => console.warn("Sheets sync failed", e)); };
  const notifyAdmins = useServerFn(notifyAdminsMachineDown);
  const notifyTech = useServerFn(notifyTechnicianMachineDown);

  async function submitDeclare(opts?: { skipDetails?: boolean }) {
    if (submitting) return;
    setSubmitting(true); setNetError(null);
    try {
      const payload = opts?.skipDetails
        ? undefined
        : { area: declareArea || null, symptom: declareSymptom || null };
      await declareBreakdown(machine.id, payload);
      fireSync();
      notifyAdmins({ data: { machineId: machine.id } }).catch((e) => console.warn("Admin push failed", e));
      notifyTech({ data: { machineId: machine.id } }).catch((e) => console.warn("Tech push failed", e));
      closeModal();
    } catch (err) {
      setNetError(err instanceof Error ? err.message : tx("Failed to declare."));
    } finally { setSubmitting(false); }
  }



  async function handleAck(e: React.FormEvent) {
    e.preventDefault();
    const names = techSlots.map((s) => s.trim()).filter(Boolean);
    if (names.length === 0 || submitting) return;
    setSubmitting(true); setNetError(null);
    try {
      await acknowledgeBreakdown(machine.id, names);
      fireSync();
      closeModal();
    } catch (err) {
      setNetError(err instanceof Error ? err.message : tx("Failed to acknowledge."));
    } finally { setSubmitting(false); }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    const names = techSlots.map((s) => s.trim()).filter(Boolean);
    if (names.length === 0 || submitting) return;
    setSubmitting(true); setNetError(null);
    try {
      await updateTechnicians(machine.id, names);
      fireSync();
      closeModal();
    } catch (err) {
      setNetError(err instanceof Error ? err.message : tx("Failed to update."));
    } finally { setSubmitting(false); }
  }


  async function handleClose(e: React.FormEvent) {
    e.preventDefault();
    if (!repairDesc.trim() || submitting) return;
    if (requiresExtras && (!machineArea || !problemType)) return;
    if (!CLOSURE_CHECKLIST.every((c) => checks[c])) return;
    setSubmitting(true); setNetError(null);
    try {
      const repairId = await closeRepair(machine.id, repairDesc, {
        machineArea: requiresExtras ? machineArea : undefined,
        problemType: requiresExtras ? problemType : undefined,
        closureNotes: closureNotes.trim() || undefined,
      });
      fireSync();
      setClosedRepairId(repairId);
      setModal("workorder");
      // Reset form state but keep modal open showing the work order link
      setTechSlots(["", "", ""]);
      setRepairDesc("");
      setMachineArea("");
      setProblemType("");
      setChecks({});
      setClosureNotes("");
      setNetError(null);
    } catch (err) {
      setNetError(err instanceof Error ? err.message : tx("Failed to close."));
    } finally { setSubmitting(false); }
  }

  const status = machine.status;
  const techList = (machine.technician_names ?? []).join(", ");

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-4 sm:gap-10 sm:p-8 select-none relative">
      <SignOutButton />
      <h1 className="text-4xl sm:text-6xl md:text-8xl font-black tracking-widest uppercase text-center">{machine.name}</h1>

      <StatusDisc status={status} />

      <div className="text-center space-y-3">
        <div className={`text-3xl sm:text-5xl md:text-7xl font-black uppercase tracking-widest ${
          status === "running" ? "text-status-running" : status === "down" ? "text-status-down" : "text-status-repair"
        }`}>
          {status === "running" ? tx("Running") : status === "down" ? tx("Down") : status === "pm" ? tx("In PM") : tx("Under Repair")}
        </div>

        {status === "down" && (
          <div className="text-base sm:text-xl text-muted-foreground space-y-1">
            <div>{tx("Breakdown declared at")}{" "}{formatTime(machine.breakdown_started_at)}</div>
            {assignedNames.length > 0 ? (
              <div className="text-foreground font-bold">{tx("Assigned:")}{" "}{assignedNames.join(", ")}</div>
            ) : (
              <div>{tx("Awaiting technician…")}</div>
            )}
          </div>
        )}
        {status === "under_repair" && (
          <div className="text-base sm:text-xl text-muted-foreground space-y-1">
            <div>
              {machine.technician_names.length > 1 ? tx("Technicians") : tx("Technician")}:{" "}
              <span className="text-foreground font-semibold">{techList}</span>
            </div>
            <div>{tx("Since")}{" "}{formatTime(machine.acknowledged_at)}</div>
          </div>
        )}
      </div>

      {status === "running" && (
        <button onClick={openDeclare} className="w-full max-w-md min-h-[80px] px-6 py-5 rounded-2xl bg-status-down text-status-down-foreground text-2xl font-black uppercase tracking-widest hover:opacity-90 active:scale-95 transition shadow-2xl sm:min-w-[320px] sm:min-h-[100px] sm:px-12 sm:py-6 sm:text-3xl">
          {tx("Declare Breakdown")}
        </button>
      )}

      {status === "down" && (
        <div className="flex flex-col items-center gap-4 w-full">
          <button onClick={openAck} className="w-full max-w-md min-h-[80px] px-6 py-5 rounded-2xl bg-status-repair text-status-repair-foreground text-2xl font-black uppercase tracking-widest hover:opacity-90 active:scale-95 transition shadow-2xl sm:min-w-[320px] sm:min-h-[100px] sm:px-12 sm:py-6 sm:text-3xl">
            {tx("Acknowledge")}
          </button>
          <AdminCancelSlot machine={machine} />
        </div>
      )}

      {status === "under_repair" && (
        <div className="flex flex-col items-center gap-4 w-full">
          <button onClick={openClose} className="w-full max-w-md min-h-[80px] px-6 py-5 rounded-2xl bg-status-running text-status-running-foreground text-2xl font-black uppercase tracking-widest hover:opacity-90 active:scale-95 transition shadow-2xl sm:min-w-[320px] sm:min-h-[100px] sm:px-12 sm:py-6 sm:text-3xl">
            {tx("Close Repair")}
          </button>
          <button onClick={openEdit} className="w-full max-w-md px-6 py-4 rounded-2xl bg-secondary text-secondary-foreground text-lg font-bold uppercase tracking-wider hover:bg-accent active:scale-95 transition sm:min-w-[320px] sm:px-8 sm:text-xl">
            {tx("Change Technicians")}
          </button>
        </div>
      )}

      <MachinePmSlot machine={machine} />

      <AdminPreferredTechsSlot machineId={machine.id} />




      {netError && !modal && (
        <div className="text-sm text-destructive">{tx("Connection issue – please notify maintenance directly")}</div>
      )}

      {modal === "declare-area" && areaOptions && (
        <ModalShell onClose={closeModal} borderClass="border-status-down">
          <div className="space-y-5 sm:space-y-6">
            <div className="text-center space-y-2">
              <div className="text-lg sm:text-2xl text-muted-foreground">{tx("Where on the machine?")}</div>
              <div className="text-2xl sm:text-4xl font-black tracking-wider uppercase">{machine.name}</div>
              <div className="text-xs sm:text-sm text-muted-foreground">{tx("Tap the area where you saw the problem.")}</div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 max-h-[50vh] overflow-y-auto pr-1">
              {areaOptions.map((a) => {
                const selected = declareArea === a;
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setDeclareArea(a)}
                    className={`min-h-[64px] rounded-xl px-3 py-3 text-sm sm:text-base font-bold text-left transition active:scale-95 ${
                      selected
                        ? "bg-status-down text-status-down-foreground ring-2 ring-status-down"
                        : "bg-secondary text-secondary-foreground hover:bg-accent"
                    }`}
                  >
                    {a}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setDeclareArea("Not sure")}
                className={`min-h-[64px] rounded-xl px-3 py-3 text-sm sm:text-base font-bold text-left transition active:scale-95 ${
                  declareArea === "Not sure"
                    ? "bg-status-down text-status-down-foreground ring-2 ring-status-down"
                    : "bg-secondary/60 text-secondary-foreground hover:bg-accent"
                }`}
              >
                {tx("Not sure")}
              </button>
            </div>
            {netError && <div className="text-sm text-destructive text-center">{netError}</div>}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => setModal("declare-symptom")}
                disabled={!declareArea}
                className="py-4 sm:py-5 rounded-2xl bg-status-down text-status-down-foreground text-lg sm:text-2xl font-black uppercase tracking-wider disabled:opacity-50"
              >
                {tx("Next")}
              </button>
              <button
                type="button"
                onClick={closeModal}
                className="py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider"
              >
                {tx("Cancel")}
              </button>
            </div>
            <button
              type="button"
              onClick={() => submitDeclare({ skipDetails: true })}
              disabled={submitting}
              className="w-full text-xs sm:text-sm text-muted-foreground underline hover:text-foreground disabled:opacity-50"
            >
              {tx("Skip & declare without details (emergency)")}
            </button>
          </div>
        </ModalShell>
      )}

      {modal === "declare-symptom" && (
        <ModalShell onClose={closeModal} borderClass="border-status-down">
          <div className="space-y-5 sm:space-y-6">
            <div className="text-center space-y-2">
              <div className="text-lg sm:text-2xl text-muted-foreground">{tx("What's happening?")}</div>
              <div className="text-2xl sm:text-4xl font-black tracking-wider uppercase">{machine.name}</div>
              {declareArea && (
                <div className="text-xs sm:text-sm text-muted-foreground">
                  {tx("Area:")}{" "}<span className="text-foreground font-semibold">{declareArea}</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {OPERATOR_SYMPTOMS.map((s) => {
                const Icon = SYMPTOM_ICONS[s.code] ?? HelpCircle;
                const selected = declareSymptom === s.code;
                return (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setDeclareSymptom(s.code)}
                    className={`min-h-[88px] rounded-xl px-3 py-3 flex flex-col items-center justify-center gap-1 text-center text-xs sm:text-sm font-bold transition active:scale-95 ${
                      selected
                        ? "bg-status-down text-status-down-foreground ring-2 ring-status-down"
                        : "bg-secondary text-secondary-foreground hover:bg-accent"
                    }`}
                  >
                    <Icon className="size-7 sm:size-8" />
                    <span className="leading-tight">{s.label}</span>
                  </button>
                );
              })}
            </div>
            {netError && <div className="text-sm text-destructive text-center">{netError}</div>}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => submitDeclare()}
                disabled={submitting}
                className="py-4 sm:py-5 rounded-2xl bg-status-down text-status-down-foreground text-lg sm:text-2xl font-black uppercase tracking-wider disabled:opacity-60"
              >
                {submitting ? "…" : tx("Declare")}
              </button>
              <button
                type="button"
                onClick={() => (areaOptions ? setModal("declare-area") : closeModal())}
                disabled={submitting}
                className="py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider flex items-center justify-center gap-2"
              >
                {areaOptions ? (<><ArrowLeft className="size-5" />{" "}{tx("Back")}</>) : tx("Cancel")}
              </button>
            </div>
            <button
              type="button"
              onClick={() => submitDeclare({ skipDetails: true })}
              disabled={submitting}
              className="w-full text-xs sm:text-sm text-muted-foreground underline hover:text-foreground disabled:opacity-50"
            >
              {tx("Skip & declare without details (emergency)")}
            </button>
          </div>
        </ModalShell>
      )}


      {modal === "ack" && (
        <ModalShell onClose={closeModal} borderClass="border-status-repair">
          <form onSubmit={handleAck} className="space-y-5 sm:space-y-6">
            <div className="text-center space-y-2">
              <div className="text-lg sm:text-2xl text-muted-foreground">{tx("Acknowledge breakdown")}</div>
              <div className="text-2xl sm:text-4xl font-black tracking-wider uppercase">{machine.name}</div>
              <div className="text-xs sm:text-sm text-muted-foreground">{tx("DOWN since")}{" "}{formatTime(machine.breakdown_started_at)}</div>
            </div>
            <OperatorReportedBanner machine={machine} accent="repair" />
            <TechnicianPickerLive slots={techSlots} setSlots={setTechSlots} accent="repair" />


            {netError && <div className="text-sm text-destructive">{netError}</div>}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <button type="submit" disabled={!techSlots.some((s) => s.trim()) || submitting} className="py-4 sm:py-5 rounded-2xl bg-status-repair text-status-repair-foreground text-lg sm:text-2xl font-black uppercase tracking-wider disabled:opacity-50">
                {submitting ? "…" : tx("Confirm")}
              </button>
              <button type="button" onClick={closeModal} className="py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider">
                {tx("Cancel")}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {modal === "edit" && (
        <ModalShell onClose={closeModal} borderClass="border-status-repair">
          <form onSubmit={handleEdit} className="space-y-5 sm:space-y-6">
            <div className="text-center space-y-2">
              <div className="text-lg sm:text-2xl text-muted-foreground">{tx("Change technicians")}</div>
              <div className="text-2xl sm:text-4xl font-black tracking-wider uppercase">{machine.name}</div>
              <div className="text-xs sm:text-sm text-muted-foreground">{tx("Up to {0}. At least 1 required.", [MAX_TECHNICIANS])}</div>
            </div>
            <TechnicianPickerLive slots={techSlots} setSlots={setTechSlots} accent="repair" />
            {netError && <div className="text-sm text-destructive">{netError}</div>}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <button type="submit" disabled={!techSlots.some((s) => s.trim()) || submitting} className="py-4 sm:py-5 rounded-2xl bg-status-repair text-status-repair-foreground text-lg sm:text-2xl font-black uppercase tracking-wider disabled:opacity-50">
                {submitting ? "…" : tx("Save")}
              </button>
              <button type="button" onClick={closeModal} className="py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider">
                {tx("Cancel")}
              </button>
            </div>
          </form>
        </ModalShell>
      )}


      {modal === "close" && (
        <ModalShell onClose={closeModal} borderClass="border-status-running">
          <form onSubmit={handleClose} className="space-y-5 sm:space-y-6">
            <div className="text-center space-y-2">
              <div className="text-lg sm:text-2xl text-muted-foreground">{tx("Close repair")}</div>
              <div className="text-2xl sm:text-4xl font-black tracking-wider uppercase">{machine.name}</div>
              <div className="text-xs sm:text-sm text-muted-foreground">
                {machine.technician_names.length > 1 ? tx("Technicians") : tx("Technician")}:{" "}
                <span className="text-foreground font-semibold">{techList}</span>
                {tx("· Since {0}", [formatTime(machine.acknowledged_at)])}
              </div>
            </div>
            <OperatorReportedBanner machine={machine} accent="running" />
            {requiresExtras && areaOptions && (

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-semibold text-muted-foreground">
                    {tx("Machine area")}{" "}<span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={machineArea}
                      onChange={(e) => setMachineArea(e.target.value)}
                      className="w-full appearance-none rounded-xl bg-secondary px-3 py-3 pr-10 text-base sm:text-lg outline-none focus:ring-2 focus:ring-status-running"
                    >
                      <option value="">{tx("Select area…")}</option>
                      {areaOptions.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-semibold text-muted-foreground">
                    {tx("Problem type")}{" "}<span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={problemType}
                      onChange={(e) => setProblemType(e.target.value)}
                      className="w-full appearance-none rounded-xl bg-secondary px-3 py-3 pr-10 text-base sm:text-lg outline-none focus:ring-2 focus:ring-status-running"
                    >
                      <option value="">{tx("Select type…")}</option>
                      {PROBLEM_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <label className="text-base sm:text-lg font-semibold">{tx("What was done")}</label>
              <textarea
                autoFocus
                value={repairDesc}
                onChange={(e) => setRepairDesc(e.target.value.slice(0, 500))}
                placeholder={tx("Describe the repair work done…")}
                rows={5}
                className="w-full rounded-xl bg-secondary px-4 py-3 text-base sm:text-lg sm:px-5 sm:py-4 outline-none focus:ring-2 focus:ring-status-running resize-none"
              />
              <div className="text-xs text-muted-foreground text-right">{repairDesc.length}/500</div>
            </div>
            <div className="space-y-3 rounded-xl border border-border bg-secondary/40 p-3 sm:p-4">
              <div className="text-base sm:text-lg font-bold uppercase tracking-wider">{tx("Final checklist")}</div>
              <div className="space-y-2">
                {CLOSURE_CHECKLIST.map((item) => (
                  <label key={item} className="flex items-center gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={!!checks[item]}
                      onChange={(e) => setChecks((p) => ({ ...p, [item]: e.target.checked }))}
                      className="size-5 sm:size-6 accent-status-running cursor-pointer shrink-0"
                    />
                    <span className="text-base sm:text-lg">{item}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-1 pt-2">
                <label className="text-sm font-semibold text-muted-foreground">
                  {tx("Notes / Observations")}{" "}<span className="text-xs">{tx("(optional)")}</span>
                </label>
                <textarea
                  value={closureNotes}
                  onChange={(e) => setClosureNotes(e.target.value.slice(0, 500))}
                  placeholder={tx("Any remarks…")}
                  rows={3}
                  className="w-full rounded-xl bg-background px-3 py-2 sm:px-4 sm:py-3 text-sm sm:text-base outline-none focus:ring-2 focus:ring-status-running resize-none"
                />
                <div className="text-xs text-muted-foreground text-right">{closureNotes.length}/500</div>
              </div>
            </div>
            {netError && <div className="text-sm text-destructive">{netError}</div>}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <button type="submit" disabled={!repairDesc.trim() || (requiresExtras && (!machineArea || !problemType)) || !CLOSURE_CHECKLIST.every((c) => checks[c]) || submitting} className="py-4 sm:py-5 rounded-2xl bg-status-running text-status-running-foreground text-lg sm:text-2xl font-black uppercase tracking-wider disabled:opacity-50">
                {submitting ? "…" : tx("Close")}
              </button>
              <button type="button" onClick={closeModal} className="py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider">
                {tx("Cancel")}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {modal === "workorder" && closedRepairId !== null && (
        <ModalShell onClose={closeModal} borderClass="border-status-running">
          <div className="text-center space-y-5 sm:space-y-6">
            <div className="space-y-2">
              <CheckCircle2 className="mx-auto size-12 sm:size-14 text-status-running" />
              <div className="text-2xl sm:text-3xl font-black tracking-wider uppercase">{tx("Repair Closed")}</div>
              <div className="text-base sm:text-lg text-muted-foreground">{tx("The repair is saved in the machine history.")}</div>
            </div>
            <div className={`grid grid-cols-1 ${isAdminUser ? "sm:grid-cols-2" : ""} gap-3 sm:gap-4`}>
              {isAdminUser && (
                <button
                  type="button"
                  onClick={() => setFollowUp(true)}
                  className="py-4 sm:py-5 rounded-2xl bg-status-running text-status-running-foreground text-lg sm:text-xl font-black uppercase tracking-wider hover:opacity-90 active:scale-95 transition"
                >
                  {tx("Follow-up work order")}
                </button>
              )}
              <button
                type="button"
                onClick={closeModal}
                className="py-4 sm:py-5 rounded-2xl bg-secondary text-secondary-foreground text-lg sm:text-2xl font-black uppercase tracking-wider"
              >
                {tx("Done")}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
      {followUp && closedRepairId && (
        <WorkOrderEditor
          defaults={{ machineId: machine.id, type: "corrective", title: tx("Follow-up: {0}", [machine.name]), repairHistoryId: closedRepairId }}
          onClose={() => { setFollowUp(false); closeModal(); }}
        />
      )}
    </div>
  );
}

function OperatorReportedBanner({
  machine,
  accent,
}: {
  machine: Machine;
  accent: "repair" | "running";
}) {
  const sLabel = symptomLabel(machine.reported_symptom);
  if (!machine.reported_area && !sLabel) return null;
  const Icon = machine.reported_symptom ? (SYMPTOM_ICONS[machine.reported_symptom] ?? HelpCircle) : HelpCircle;
  const border = accent === "repair" ? "border-status-repair/50" : "border-status-running/50";
  const bg = accent === "repair" ? "bg-status-repair/10" : "bg-status-running/10";
  return (
    <div className={`rounded-xl border ${border} ${bg} p-3 sm:p-4 flex items-start gap-3`}>
      <Icon className="size-6 sm:size-7 shrink-0 mt-0.5" />
      <div className="space-y-1 min-w-0">
        <div className="text-[10px] sm:text-xs uppercase tracking-wider text-muted-foreground font-bold">
          {tx("Operator reported")}
        </div>
        {machine.reported_area && (
          <div className="text-sm sm:text-base">
            <span className="text-muted-foreground">{tx("Area:")}</span>{" "}
            <span className="font-semibold">{machine.reported_area}</span>
          </div>
        )}
        {sLabel && (
          <div className="text-sm sm:text-base">
            <span className="text-muted-foreground">{tx("Symptom:")}</span>{" "}
            <span className="font-semibold">{sLabel}</span>
          </div>
        )}
      </div>
    </div>
  );
}



function TechnicianPickerLive({
  slots,
  setSlots,
  accent,
}: {
  slots: string[];
  setSlots: (s: string[]) => void;
  accent: "repair";
}) {
  const { data: dbNames } = useActiveTechnicianNames();
  // Fall back to constant if DB hasn't loaded yet, plus include any current
  // selections that may no longer exist in the DB so they stay visible.
  const baseList = dbNames ?? [];
  const extras = slots.map((s) => s.trim()).filter((s) => s && !baseList.includes(s));
  const list = [...baseList, ...extras];
  const ring = accent === "repair" ? "focus:ring-status-repair" : "";

  function setSlot(i: number, v: string) {
    const next = [...slots];
    next[i] = v;
    setSlots(next);
  }
  function clearSlot(i: number) {
    const next = [...slots];
    next[i] = "";
    setSlots(next);
  }

  return (
    <div className="space-y-3">
      {Array.from({ length: MAX_TECHNICIANS }).map((_, i) => {
        const others = slots.filter((_, j) => j !== i).map((s) => s.trim()).filter(Boolean);
        const value = slots[i] ?? "";
        const required = i === 0;
        return (
          <div key={i} className="space-y-1">
            <label className="text-sm font-semibold text-muted-foreground">
              {tx("Technician {0}", [i + 1])}{" "}{required ? <span className="text-destructive">*</span> : <span className="text-muted-foreground">{tx("(optional)")}</span>}
            </label>
            <div className="relative">
              <select
                autoFocus={i === 0}
                value={value}
                onChange={(e) => setSlot(i, e.target.value)}
                className={`w-full appearance-none rounded-xl bg-secondary px-4 py-3 pr-16 text-lg sm:px-5 sm:py-4 sm:pr-20 sm:text-2xl outline-none focus:ring-2 ${ring}`}
              >
                <option value="">{required ? tx("Select technician…") : tx("— none —")}</option>
                {list.map((name) => (
                  <option key={name} value={name} disabled={others.includes(name) && name !== value}>
                    {name}
                  </option>
                ))}
              </select>
              {value && (
                <button
                  type="button"
                  onClick={() => clearSlot(i)}
                  className="absolute right-10 sm:right-12 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-accent"
                  title={tx("Clear")}
                >
                  <X className="size-5 text-muted-foreground" />
                </button>
              )}
              <ChevronDown className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 size-5 sm:size-6 text-muted-foreground pointer-events-none" />

            </div>
          </div>
        );
      })}
    </div>
  );
}

function ModalShell({
  onClose,
  borderClass,
  children,
}: {
  onClose: () => void;
  borderClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl sm:rounded-3xl border-2 ${borderClass} bg-card p-5 sm:p-8 shadow-2xl my-auto`}>
        {children}
      </div>
    </div>
  );
}

function StatusDisc({ status }: { status: Machine["status"] }) {
  const common = "size-[200px] sm:size-[300px] md:size-[380px] rounded-full flex items-center justify-center border-[8px] sm:border-[10px]";
  const iconCls = "size-24 sm:size-32 md:size-40";
  if (status === "running") {
    return (
      <div className={`${common} bg-status-running/30 border-status-running animate-glow-running`}>
        <CheckCircle2 className={`${iconCls} text-status-running`} strokeWidth={2.5} />
      </div>
    );
  }
  if (status === "down") {
    return (
      <div className={`${common} bg-status-down/40 border-status-down animate-andon-pulse`}>
        <AlertTriangle className={`${iconCls} text-status-down-foreground`} strokeWidth={2.5} />
      </div>
    );
  }
  return (
    <div className={`${common} bg-status-repair/40 border-status-repair`}>
      <Wrench className={`${iconCls} text-status-repair-foreground`} strokeWidth={2.5} />
    </div>
  );
}

