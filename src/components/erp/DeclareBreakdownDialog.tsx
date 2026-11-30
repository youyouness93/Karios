import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Siren } from "lucide-react";
import { declareBreakdown, getMachineAreas, OPERATOR_SYMPTOMS, type Machine } from "@/lib/andon";
import { notifyAdminsMachineDown } from "@/lib/push.functions";
import { notifyTechnicianMachineDown } from "@/lib/tech-notify.functions";
import { Btn, Modal } from "./erp";

/** Admin / supervisor: declare a breakdown on any running machine. */
export function DeclareBreakdownDialog({
  machines,
  initialMachineId,
  onClose,
}: {
  machines: Machine[];
  initialMachineId?: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const notifyTech = useServerFn(notifyTechnicianMachineDown);
  const notifyAdmins = useServerFn(notifyAdminsMachineDown);
  const running = machines.filter((m) => m.status === "running").sort((a, b) => a.name.localeCompare(b.name));
  const [machineId, setMachineId] = useState<number | "">(initialMachineId ?? "");
  const [symptom, setSymptom] = useState("");
  const [area, setArea] = useState("");
  const [busy, setBusy] = useState(false);
  const machine = running.find((m) => m.id === machineId);
  const areas = machine ? getMachineAreas(machine) : null;

  async function submit() {
    if (!machineId) return;
    setBusy(true);
    try {
      await declareBreakdown(Number(machineId), { symptom: symptom || null, area: area || null });
      await Promise.allSettled([
        notifyTech({ data: { machineId: Number(machineId) } }),
        notifyAdmins({ data: { machineId: Number(machineId) } }),
      ]);
      toast.success(`Breakdown declared on ${machine?.name ?? "machine"}. Technician notified.`);
      qc.invalidateQueries({ queryKey: ["machines"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={
        <span className="inline-flex items-center gap-2">
          <Siren className="size-4 text-status-down" /> Declare a breakdown
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="danger" onClick={submit} busy={busy} disabled={!machineId}>
            Declare breakdown
          </Btn>
        </>
      }
    >
      <div className="grid gap-3">
        <label>
          <span className="erp-label">Machine</span>
          <select className="erp-select" value={machineId} onChange={(e) => { setMachineId(e.target.value ? Number(e.target.value) : ""); setArea(""); }}>
            <option value="">Select a running machine…</option>
            {running.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="erp-label">Symptom</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {OPERATOR_SYMPTOMS.map((s) => (
              <button
                key={s.code}
                type="button"
                onClick={() => setSymptom(symptom === s.code ? "" : s.code)}
                className={`rounded border px-2 py-1.5 text-xs font-medium ${symptom === s.code ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card hover:bg-secondary"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <label>
          <span className="erp-label">Area (optional)</span>
          {areas ? (
            <select className="erp-select" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">—</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          ) : (
            <input className="erp-input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Where on the machine?" />
          )}
        </label>
      </div>
    </Modal>
  );
}
