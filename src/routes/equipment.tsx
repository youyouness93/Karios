import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Factory, Plus, Search } from "lucide-react";
import { categoriesOf, categoryKey, categoryMeta, KNOWN_CATEGORIES } from "@/lib/andon";
import { useMachines } from "@/hooks/use-machines";
import { useOverview } from "@/hooks/use-overview";
import { listWorkOrders } from "@/lib/work-orders.functions";
import { listPmsAdmin } from "@/lib/pm.functions";
import { createMachineAdmin, listStationsAdmin } from "@/lib/stations.functions";
import { formatPmDate } from "@/components/pm/PmPanel";
import {
  Btn,
  EmptyState,
  Kpi,
  KpiStrip,
  MachineStatusPill,
  Modal,
  PageBody,
  PageHeader,
  Panel,
  PanelHeader,
} from "@/components/erp/erp";
import { currentOrg } from "@/lib/current-org";

import { tx } from "@/lib/i18n";
export const Route = createFileRoute("/equipment")({
  head: () => ({ meta: [{ title: tx("Equipment — Karios") }] }),
  component: EquipmentPage,
});

function EquipmentPage() {
  const navigate = useNavigate();
  const { data: machines } = useMachines();
  const { data: overview } = useOverview(30);
  const woFn = useServerFn(listWorkOrders);
  const { data: wos } = useQuery({ queryKey: ["work-orders", "active"], queryFn: () => woFn({ data: { status: "active", limit: 1000 } }) });
  const pmFn = useServerFn(listPmsAdmin);
  const { data: pms } = useQuery({ queryKey: ["pm-admin"], queryFn: () => pmFn() });
  const stationsFn = useServerFn(listStationsAdmin);
  const { data: stations } = useQuery({ queryKey: ["admin-stations"], queryFn: () => stationsFn() });
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [adding, setAdding] = useState(false);

  const mlist = machines ?? [];
  const stats = useMemo(() => new Map((overview?.sections ?? []).flatMap((s) => s.machines).map((m) => [m.id, m])), [overview]);
  const openWo = useMemo(() => {
    const map = new Map<number, number>();
    for (const w of wos ?? []) if (w.machine_id) map.set(w.machine_id, (map.get(w.machine_id) ?? 0) + 1);
    return map;
  }, [wos]);
  const nextPm = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of (pms ?? []).filter((x) => x.status === "planned").sort((a, b) => a.planned_start.localeCompare(b.planned_start)))
      if (!map.has(p.machine_id)) map.set(p.machine_id, p.planned_start);
    return map;
  }, [pms]);
  const stationName = useMemo(() => new Map((stations ?? []).map((s) => [s.id, s.code])), [stations]);

  const cats = categoriesOf(mlist).filter((c) => category === "all" || c.key === category);
  const needle = q.trim().toLowerCase();
  const visible = (catKey: string) =>
    mlist
      .filter((m) => m.category === catKey && (!needle || m.name.toLowerCase().includes(needle)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const fleetAvail = overview?.kpis.availability;

  return (
    <>
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? tx("Karios") }, { label: tx("Maintenance") }, { label: tx("Equipment") }]}
        title={tx("Equipment")}
        sub={tx("{0} machines", [mlist.length])}
        toolbar={
          <Btn variant="primary" onClick={() => setAdding(true)}>
            <Plus />{" "}{tx("New machine")}
          </Btn>
        }
      />
      <PageBody>
        <KpiStrip>
          <Kpi label={tx("Machines")} value={mlist.length} hint={tx("{0} categories", [categoriesOf(mlist).length])} />
          <Kpi label={tx("Availability · 30 d")} value={fleetAvail != null ? fleetAvail.toFixed(1) : "—"} unit="%" />
          <Kpi label={tx("Breakdowns · 30 d")} value={overview?.kpis.incidents ?? "—"} />
          <Kpi label={tx("Open work orders")} value={(wos ?? []).length} />
          <Kpi label={tx("PM planned")} value={(pms ?? []).filter((p) => p.status === "planned").length} />
        </KpiStrip>

        <Panel>
          <PanelHeader
            title={tx("Equipment list")}
            right={
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input className="erp-input h-7 w-44 pl-7 text-xs" placeholder={tx("Find a machine")} value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <select className="erp-select h-7 w-auto text-xs" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={tx("Category")}>
                  <option value="all">{tx("All categories")}</option>
                  {categoriesOf(mlist).map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </>
            }
          />
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{tx("Machine")}</th>
                  <th>{tx("Station")}</th>
                  <th>{tx("Type")}</th>
                  <th>{tx("Status")}</th>
                  <th className="r">{tx("Avail. 30 d")}</th>
                  <th className="r">{tx("Breakdowns")}</th>
                  <th className="r">{tx("Downtime")}</th>
                  <th className="r">{tx("MTTR")}</th>
                  <th className="r">{tx("Open WOs")}</th>
                  <th>{tx("Next PM")}</th>
                </tr>
              </thead>
              <tbody>
                {cats.map((c) => {
                  const list = visible(c.key);
                  if (!list.length) return null;
                  return [
                    <tr key={`g-${c.key}`} className="group-row">
                      <td colSpan={10}>
                        {c.label} · {list.length}
                      </td>
                    </tr>,
                    ...list.map((m) => {
                      const s = stats.get(m.id);
                      return (
                        <tr key={m.id} className="is-link" onClick={() => navigate({ to: "/machine/$id", params: { id: m.id } as never })}>
                          <td className="font-semibold">{m.name}</td>
                          <td className="text-muted-foreground">{m.station_id ? stationName.get(m.station_id) ?? "—" : "—"}</td>
                          <td className="text-muted-foreground">{m.machine_type || "—"}</td>
                          <td>
                            <MachineStatusPill status={m.status} />
                          </td>
                          <td className={`num r ${s && s.availability < 95 ? "font-semibold text-status-down" : ""}`}>{s ? `${s.availability.toFixed(1)} %` : "—"}</td>
                          <td className="num r">{s?.incidents ?? "—"}</td>
                          <td className="num r">{s ? `${(s.downtimeMin / 60).toFixed(1)} h` : "—"}</td>
                          <td className="num r">{s?.mttrMin != null ? tx("{0} min", [Math.round(s.mttrMin)]) : "—"}</td>
                          <td className="num r">{openWo.get(m.id) ?? 0}</td>
                          <td className="num text-xs">{nextPm.has(m.id) ? formatPmDate(nextPm.get(m.id)) : <span className="text-muted-foreground">—</span>}</td>
                        </tr>
                      );
                    }),
                  ];
                })}
              </tbody>
            </table>
            {mlist.length === 0 && (
              <EmptyState icon={<Factory />} title={tx("No machines yet")}>
                {tx("Add your first machine. Then give it a PIN (Settings) or attach it to a shop-floor station.")}
              </EmptyState>
            )}
          </div>
        </Panel>
      </PageBody>
      {adding && <NewMachineDialog stations={stations ?? []} existing={mlist.map((m) => m.category)} onClose={() => setAdding(false)} />}
    </>
  );
}

function NewMachineDialog({
  stations,
  existing,
  onClose,
}: {
  stations: { id: string; code: string; name: string }[];
  existing: string[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const create = useServerFn(createMachineAdmin);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [station, setStation] = useState("");
  const [busy, setBusy] = useState(false);
  const suggestions = categoriesOf([...existing.map((c) => ({ category: c })), ...KNOWN_CATEGORIES.map((c) => ({ category: c.key }))]);

  async function submit() {
    setBusy(true);
    try {
      await create({
        data: { name: name.trim(), category: categoryKey(category || "other"), machineType: type.trim() || null, stationId: station || null },
      });
      toast.success(tx("{0} added", [name.trim()]));
      qc.invalidateQueries({ queryKey: ["machines"] });
      qc.invalidateQueries({ queryKey: ["admin-all-machines"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? tx(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={tx("New machine")}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>{tx("Cancel")}</Btn>
          <Btn variant="primary" onClick={submit} busy={busy} disabled={!name.trim()}>
            {tx("Add machine")}
          </Btn>
        </>
      }
    >
      <div className="grid gap-3">
        <label>
          <span className="erp-label">{tx("Name *")}</span>
          <input className="erp-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={tx("e.g. Press 04")} autoFocus />
        </label>
        <label>
          <span className="erp-label">{tx("Category")}</span>
          <input className="erp-input" list="equipment-categories" value={category} onChange={(e) => setCategory(e.target.value)} placeholder={tx("e.g. Presses")} />
          <datalist id="equipment-categories">
            {suggestions.map((c) => (
              <option key={c.key} value={c.key}>
                {categoryMeta(c.key).label}
              </option>
            ))}
          </datalist>
        </label>
        <label>
          <span className="erp-label">{tx("Type / model")}</span>
          <input className="erp-input" value={type} onChange={(e) => setType(e.target.value)} placeholder={tx("Optional")} />
        </label>
        <label>
          <span className="erp-label">{tx("Station")}</span>
          <select className="erp-select" value={station} onChange={(e) => setStation(e.target.value)}>
            <option value="">{tx("— None —")}</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  );
}
