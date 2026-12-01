import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EmptyState, Kpi, KpiStrip, PageBody, PageHeader, Panel, PanelHeader } from "@/components/erp/erp";
import { AccountPill, HealthBar, LEAD_STATUS, LeadPill, ago, daysUntil, fmtDate } from "@/components/hq/hq-ui";
import { hqOverview } from "@/lib/hq.functions";
import { usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hq/")({ component: Overview });

const GOAL = 7000; // monthly recurring revenue target (USD)

function Overview() {
  const fn = useServerFn(hqOverview);
  const q = useQuery({ queryKey: ["hq-overview"], queryFn: () => fn(), refetchInterval: 60_000 });
  const d = q.data;
  const pct = d ? Math.min(100, (d.mrr / GOAL) * 100) : 0;

  return (
    <>
      <PageHeader crumbs={[{ label: "Karios HQ" }]} title="Overview" sub="Revenue, sales pipeline and customer health" />
      <PageBody>
        {q.error && <Panel className="p-4 text-status-down">{(q.error as Error).message}</Panel>}
        {!d ? (
          <Panel className="p-6 text-muted-foreground">Loading…</Panel>
        ) : (
          <>
            <Panel accent="primary" className="p-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Monthly recurring revenue</div>
                  <div className="num mt-1 text-4xl font-semibold">{usd(d.mrr)}</div>
                  <div className="text-muted-foreground">
                    {usd(d.mrr * 12)} per year · goal {usd(GOAL)}/month
                  </div>
                </div>
                <div className="text-right">
                  <div className="num text-2xl font-semibold text-primary">{Math.round(pct)}%</div>
                  <div className="text-xs text-muted-foreground">of goal</div>
                </div>
              </div>
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
              </div>
              {d.pilotsValue > 0 && (
                <div className="mt-2 text-xs text-muted-foreground">
                  + {usd(d.pilotsValue)}/month if every pilot in progress signs ({Math.round(Math.min(100, ((d.mrr + d.pilotsValue) / GOAL) * 100))}% of goal)
                </div>
              )}
            </Panel>

            <KpiStrip>
              <Kpi label="New demo requests" value={d.counts.newLeads} tone={d.counts.newLeads ? "down" : undefined} hint="Not contacted yet" />
              <Kpi label="Follow-ups due" value={d.counts.followUpsDue} tone={d.counts.followUpsDue ? "repair" : undefined} hint="Today or overdue" />
              <Kpi label="Open pipeline" value={usd(d.pipelineValue)} unit="/mo" hint={`${d.counts.openLeads} open requests`} spark={d.leadsPerWeek} />
              <Kpi label="Pilots" value={d.counts.pilots} hint={`${usd(d.pilotsValue)}/mo potential`} />
              <Kpi label="Paying customers" value={d.counts.active} hint={d.counts.cancelled ? `${d.counts.cancelled} cancelled` : undefined} />
              <Kpi label="Past due" value={d.counts.pastDue} tone={d.counts.pastDue ? "down" : undefined} />
            </KpiStrip>

            <Panel>
              <PanelHeader title="Sales funnel" meta="All demo requests by stage" right={<Link to="/hq/leads" className="text-xs font-semibold text-primary hover:underline">Open the list</Link>} />
              <div className="grid grid-cols-3 gap-px bg-line-soft sm:grid-cols-6">
                {Object.entries(LEAD_STATUS).map(([k, s]) => (
                  <Link key={k} to="/hq/leads" search={{ status: k }} className="bg-card px-3.5 py-3 hover:bg-secondary">
                    <div className="text-[11px] text-muted-foreground">{s.label}</div>
                    <div className="num text-xl font-semibold">{d.counts.leadsByStatus[k] ?? 0}</div>
                  </Link>
                ))}
              </div>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel>
                <PanelHeader title="Latest demo requests" />
                {d.recentLeads.length === 0 ? (
                  <EmptyState title="No demo requests yet">They appear here as soon as someone fills in the form on karios.ca/demo.</EmptyState>
                ) : (
                  <ul className="divide-y divide-line-soft">
                    {d.recentLeads.map((l) => (
                      <li key={l.id}>
                        <Link to="/hq/leads/$id" params={{ id: l.id }} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-secondary">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{l.company}</div>
                            <div className="truncate text-xs text-muted-foreground">
                              {l.name}
                              {l.role ? ` · ${l.role}` : ""}
                              {l.machines ? ` · ${l.machines} machines` : ""}
                            </div>
                          </div>
                          <LeadPill status={l.status} />
                          <span className="w-20 text-right text-xs text-muted-foreground">{ago(l.created_at)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel>
                <PanelHeader title="Follow-ups" meta="Next actions you planned" />
                {d.followUps.length === 0 ? (
                  <EmptyState title="Nothing planned">Set a follow-up date on a demo request to see it here.</EmptyState>
                ) : (
                  <ul className="divide-y divide-line-soft">
                    {d.followUps.map((l) => {
                      const days = daysUntil(l.next_follow_up);
                      return (
                        <li key={l.id}>
                          <Link to="/hq/leads/$id" params={{ id: l.id }} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-secondary">
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold">{l.company}</div>
                              <div className="truncate text-xs text-muted-foreground">{l.notes?.split("\n")[0] || l.name}</div>
                            </div>
                            <span className={cn("num text-xs font-semibold", days != null && days <= 0 ? "text-status-down" : "text-muted-foreground")}>
                              {days == null ? "" : days < 0 ? `${-days} d late` : days === 0 ? "Today" : fmtDate(l.next_follow_up)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>

              <Panel>
                <PanelHeader title="Pilots in progress" />
                {d.pilotsEnding.length === 0 ? (
                  <EmptyState title="No pilot in progress">Convert a demo request into a pilot from its page.</EmptyState>
                ) : (
                  <ul className="divide-y divide-line-soft">
                    {d.pilotsEnding.map((c) => {
                      const days = daysUntil(c.pilotEndsAt);
                      return (
                        <li key={c.id}>
                          <Link to="/hq/customers/$id" params={{ id: c.id }} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-secondary">
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold">{c.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {c.machines} machines · {usd(c.listPrice)}/mo if signed
                              </div>
                            </div>
                            <HealthBar value={c.health} />
                            <span className={cn("num w-20 text-right text-xs font-semibold", days != null && days <= 5 ? "text-status-down" : "text-muted-foreground")}>
                              {days == null ? "" : days < 0 ? "Ended" : `${days} d left`}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>

              <Panel accent={d.atRisk.length ? "down" : undefined}>
                <PanelHeader title="Customers at risk" meta="Low usage: call them before they cancel" />
                {d.atRisk.length === 0 ? (
                  <EmptyState title="All customers are using Karios" />
                ) : (
                  <ul className="divide-y divide-line-soft">
                    {d.atRisk.map((c) => (
                      <li key={c.id}>
                        <Link to="/hq/customers/$id" params={{ id: c.id }} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-secondary">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{c.name}</div>
                            <div className="text-xs text-muted-foreground">Last breakdown {ago(c.lastBreakdownAt)}</div>
                          </div>
                          <AccountPill status={c.status} />
                          <HealthBar value={c.health} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
