import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Btn, EmptyState, Field, Fields, Kpi, KpiStrip, PageBody, PageHeader, Panel, PanelHeader } from "@/components/erp/erp";
import { ACCOUNT_STATUS, AccountPill, HealthBar, ago, daysUntil, fmtDate, healthLabel, hqInput } from "@/components/hq/hq-ui";
import { hqGetCustomer, hqUpdateCustomer } from "@/lib/hq.functions";
import { usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hq/customers/$id")({ component: CustomerPage });

type AccountStatus = "internal" | "pilot" | "active" | "past_due" | "cancelled";

function CustomerPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const get = useServerFn(hqGetCustomer);
  const update = useServerFn(hqUpdateCustomer);
  const q = useQuery({ queryKey: ["hq-customer", id], queryFn: () => get({ data: { id } }) });
  const c = q.data?.summary;

  const [status, setStatus] = useState<AccountStatus>("pilot");
  const [pilotEnds, setPilotEnds] = useState("");
  const [cycle, setCycle] = useState<"annual" | "monthly">("annual");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!c) return;
    setStatus(c.status);
    setPilotEnds(c.pilotEndsAt ?? "");
    setCycle(c.billingCycle);
    setNotes(c.notes ?? "");
  }, [c]);

  async function save() {
    setSaving(true);
    try {
      await update({ data: { id, account_status: status, pilot_ends_at: pilotEnds || null, billing_cycle: cycle, notes: notes || null } });
      await Promise.all(["hq-customer", "hq-customers", "hq-overview"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success("Account updated");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (q.isLoading) return <div className="p-6 text-muted-foreground">Loading…</div>;
  if (!c) return <div className="p-6 text-status-down">{(q.error as Error)?.message ?? "Customer not found"}</div>;

  const left = c.status === "pilot" ? daysUntil(c.pilotEndsAt) : null;
  const gain = c.medianMttaMinFirst30d && c.medianMttaMin30d ? (c.medianMttaMin30d - c.medianMttaMinFirst30d) / c.medianMttaMinFirst30d : null;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Karios HQ", to: "/hq" }, { label: "Customers", to: "/hq/customers" }]}
        title={c.name}
        badge={<AccountPill status={c.status} />}
        sub={`Company code ${c.slug} · ${c.timezone} · customer since ${fmtDate(c.createdAt)}`}
      />
      <PageBody>
        <KpiStrip>
          <Kpi label="MRR" value={c.mrr ? usd(c.mrr) : "—"} hint={c.status === "pilot" ? `${usd(c.listPrice)}/mo if signed` : `${c.billingCycle} billing`} />
          <Kpi label="Machines" value={c.machines} />
          <Kpi label="Accounts" value={c.users} hint={`${c.technicians} technicians, incl. device logins`} />
          <Kpi label="Breakdowns" value={c.breakdowns7d} unit="7 d" hint={`${c.breakdowns30d} in 30 days`} />
          <Kpi label="Open work orders" value={c.openWorkOrders} />
          <Kpi label="Health" value={c.health} unit="/100" tone={c.health < 40 ? "down" : c.health < 70 ? "repair" : undefined} hint={healthLabel(c.health)} />
        </KpiStrip>

        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="grid content-start gap-4">
            <Panel accent="running">
              <PanelHeader title="Their results with Karios" meta="Use this at renewal and when selling more machines" />
              <div className="grid grid-cols-3 divide-x divide-line-soft">
                <div className="p-4">
                  <div className="text-[11px] text-muted-foreground">MTTA, first 30 days</div>
                  <div className="num text-2xl font-semibold">{c.medianMttaMinFirst30d != null ? `${c.medianMttaMinFirst30d.toFixed(1)} min` : "—"}</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-muted-foreground">MTTA, last 30 days</div>
                  <div className="num text-2xl font-semibold">{c.medianMttaMin30d != null ? `${c.medianMttaMin30d.toFixed(1)} min` : "—"}</div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-muted-foreground">Change</div>
                  <div className={cn("num text-2xl font-semibold", gain == null ? "" : gain <= 0 ? "text-status-running" : "text-status-down")}>
                    {gain == null ? "—" : `${gain > 0 ? "+" : ""}${Math.round(gain * 100)}%`}
                  </div>
                </div>
              </div>
              <div className="border-t border-line-soft px-4 py-2.5 text-xs text-muted-foreground">
                Acknowledged before escalation or closing: {c.ackRate30d != null ? `${Math.round(c.ackRate30d * 100)}%` : "—"} of breakdowns in the last 30 days ·
                last breakdown {ago(c.lastBreakdownAt)}
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="People" meta="Personal accounts (PIN devices not listed)" />
              {q.data!.people.length === 0 ? (
                <EmptyState title="No personal accounts" />
              ) : (
                <ul className="divide-y divide-line-soft">
                  {q.data!.people.map((p) => (
                    <li key={p.email} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <a href={`mailto:${p.email}`} className="truncate text-primary hover:underline">{p.email}</a>
                      <span className="shrink-0 text-xs text-muted-foreground">signed in {ago(p.lastSignIn)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel>
              <PanelHeader title="History" />
              {q.data!.leads.map((l) => (
                <Link key={l.id} to="/hq/leads/$id" params={{ id: l.id }} className="flex items-center justify-between border-b border-line-soft px-3.5 py-2.5 hover:bg-secondary">
                  <span>Demo request from {l.name}{l.role ? `, ${l.role}` : ""}</span>
                  <span className="text-xs text-muted-foreground">{fmtDate(l.created_at)}</span>
                </Link>
              ))}
              {q.data!.log.map((e, i) => (
                <div key={i} className="flex items-center justify-between gap-3 border-b border-line-soft px-3.5 py-2.5 last:border-0">
                  <span className="font-mono text-xs">{e.action}</span>
                  <span className="text-xs text-muted-foreground">{e.actor_email} · {fmtDate(e.at, true)}</span>
                </div>
              ))}
              {q.data!.leads.length === 0 && q.data!.log.length === 0 && <EmptyState title="No history yet" />}
            </Panel>
          </div>

          <div className="grid content-start gap-4">
            <Panel>
              <PanelHeader title="Account" right={<HealthBar value={c.health} />} />
              <Fields cols={2}>
                <Field label="Pilot ends">
                  {c.status === "pilot" ? (
                    <span className={cn(left != null && left <= 5 && "text-status-down")}>
                      {fmtDate(c.pilotEndsAt)} {left != null && `(${left < 0 ? "ended" : `${left} d left`})`}
                    </span>
                  ) : (
                    "—"
                  )}
                </Field>
                <Field label="List price">{usd(c.listPrice)}/month</Field>
              </Fields>
              <div className="grid gap-3 p-3.5">
                <label className="grid gap-1">
                  <span className="text-[11px] text-muted-foreground">Status</span>
                  <select className={hqInput} value={status} onChange={(e) => setStatus(e.target.value as AccountStatus)}>
                    {Object.entries(ACCOUNT_STATUS).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    <span className="text-[11px] text-muted-foreground">Pilot end date</span>
                    <input type="date" className={hqInput} value={pilotEnds} onChange={(e) => setPilotEnds(e.target.value)} />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[11px] text-muted-foreground">Billing</span>
                    <select className={hqInput} value={cycle} onChange={(e) => setCycle(e.target.value as "annual" | "monthly")}>
                      <option value="annual">Annual</option>
                      <option value="monthly">Monthly (+15%)</option>
                    </select>
                  </label>
                </div>
                <label className="grid gap-1">
                  <span className="text-[11px] text-muted-foreground">Private notes</span>
                  <textarea className={cn(hqInput, "h-auto min-h-[140px] py-2")} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contract, contacts, renewal date, promises made…" />
                </label>
                <div className="flex justify-end">
                  <Btn variant="primary" busy={saving} onClick={save}>Save</Btn>
                </div>
              </div>
            </Panel>
            <p className="px-1 text-xs text-muted-foreground">
              Mark an account <b>Active</b> when they sign: its price is then counted in your monthly recurring revenue. Invoices and payments will come with Stripe.
            </p>
          </div>
        </div>
      </PageBody>
    </>
  );
}
