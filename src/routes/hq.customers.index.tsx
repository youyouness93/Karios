import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EmptyState, PageBody, PageHeader, Panel } from "@/components/erp/erp";
import { AccountPill, HealthBar, ago, daysUntil } from "@/components/hq/hq-ui";
import { hqListCustomers } from "@/lib/hq.functions";
import { usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hq/customers/")({ component: Customers });

const ORDER = { past_due: 0, pilot: 1, active: 2, cancelled: 3, internal: 4 } as Record<string, number>;

function Customers() {
  const fn = useServerFn(hqListCustomers);
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["hq-customers"], queryFn: () => fn(), refetchInterval: 120_000 });
  const rows = [...(q.data ?? [])].sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || b.mrr - a.mrr);

  return (
    <>
      <PageHeader crumbs={[{ label: "Karios HQ", to: "/hq" }]} title="Customers" sub="Every company using Karios, with its usage and results" />
      <PageBody>
        <Panel>
          {q.isLoading ? (
            <div className="p-6 text-muted-foreground">Loading…</div>
          ) : rows.length === 0 ? (
            <EmptyState title="No customers yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px]">
                <thead className="bg-secondary text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-semibold">Company</th>
                    <th className="px-3.5 py-2 font-semibold">Status</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Machines</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Accounts</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Breakdowns 7 d</th>
                    <th className="px-3.5 py-2 text-right font-semibold">MTTA start → now</th>
                    <th className="px-3.5 py-2 font-semibold">Health</th>
                    <th className="px-3.5 py-2 text-right font-semibold">MRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {rows.map((c) => {
                    const left = c.status === "pilot" ? daysUntil(c.pilotEndsAt) : null;
                    const gain = c.medianMttaMinFirst30d && c.medianMttaMin30d ? (c.medianMttaMin30d - c.medianMttaMinFirst30d) / c.medianMttaMinFirst30d : null;
                    return (
                      <tr key={c.id} onClick={() => navigate({ to: "/hq/customers/$id", params: { id: c.id } })} className={cn("cursor-pointer hover:bg-secondary", c.status === "internal" && "opacity-60")}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold">{c.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">{c.slug}</div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <AccountPill status={c.status} />
                          {left != null && <div className={cn("mt-0.5 text-[11px]", left <= 5 ? "font-semibold text-status-down" : "text-muted-foreground")}>{left < 0 ? "Pilot ended" : `${left} d left`}</div>}
                        </td>
                        <td className="num px-3.5 py-2.5 text-right">{c.machines}</td>
                        <td className="num px-3.5 py-2.5 text-right">{c.users}</td>
                        <td className="num px-3.5 py-2.5 text-right">
                          {c.breakdowns7d}
                          <div className="text-[11px] text-muted-foreground">last {ago(c.lastBreakdownAt)}</div>
                        </td>
                        <td className="num px-3.5 py-2.5 text-right">
                          {c.medianMttaMin30d == null && c.medianMttaMinFirst30d == null
                            ? "—"
                            : `${c.medianMttaMinFirst30d?.toFixed(1) ?? "—"} → ${c.medianMttaMin30d?.toFixed(1) ?? "—"} min`}
                          {gain != null && <div className={cn("text-[11px]", gain <= 0 ? "text-status-running" : "text-status-down")}>{gain > 0 ? "+" : ""}{Math.round(gain * 100)}%</div>}
                        </td>
                        <td className="px-3.5 py-2.5"><HealthBar value={c.health} /></td>
                        <td className="num px-3.5 py-2.5 text-right font-semibold">{c.mrr ? usd(c.mrr) : <span className="font-normal text-muted-foreground">{c.status === "pilot" ? `${usd(c.listPrice)}*` : "—"}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <p className="text-xs text-muted-foreground">
          * Pilots: price if they sign. Health score (0–100): machines and technicians set up, at least 3 users, breakdowns declared in the last 7 days,
          80%+ of breakdowns acknowledged, work orders updated in the last 14 days. MTTA: median time to acknowledge in the first 30 days of use vs the last 30 days.
        </p>
      </PageBody>
    </>
  );
}
