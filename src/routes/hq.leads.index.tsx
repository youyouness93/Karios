import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { z } from "zod";
import { EmptyState, PageBody, PageHeader, PageTab, Panel } from "@/components/erp/erp";
import { LEAD_STATUS, LeadPill, ago, daysUntil, fmtDate, hqInput } from "@/components/hq/hq-ui";
import { hqListLeads } from "@/lib/hq.functions";
import { monthlyPrice, usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hq/leads/")({
  validateSearch: z.object({ status: z.string().optional() }),
  component: Leads,
});

function Leads() {
  const { status } = Route.useSearch();
  const navigate = useNavigate();
  const fn = useServerFn(hqListLeads);
  const q = useQuery({ queryKey: ["hq-leads"], queryFn: () => fn(), refetchInterval: 60_000 });
  const [search, setSearch] = useState("");
  const tab = status ?? "open";

  const rows = useMemo(() => {
    const all = q.data ?? [];
    const s = search.trim().toLowerCase();
    return all
      .filter((l) => (tab === "all" ? true : tab === "open" ? !["won", "lost"].includes(l.status) : l.status === tab))
      .filter((l) => !s || [l.company, l.name, l.email, l.role, l.country].some((v) => v?.toLowerCase().includes(s)));
  }, [q.data, tab, search]);

  const count = (k: string) =>
    (q.data ?? []).filter((l) => (k === "all" ? true : k === "open" ? !["won", "lost"].includes(l.status) : l.status === k)).length;

  const tabs = [["open", "Open"], ...Object.entries(LEAD_STATUS).map(([k, v]) => [k, v.label]), ["all", "All"]];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Karios HQ", to: "/hq" }]}
        title="Demo requests"
        sub="Everyone who filled in the form on karios.ca/demo"
        tabs={tabs.map(([k, label]) => (
          <PageTab key={k} to="/hq/leads" search={{ status: k }} active={tab === k}>
            {label} <span className="num ml-1 text-muted-foreground">{count(k)}</span>
          </PageTab>
        ))}
      />
      <PageBody>
        <input className={cn(hqInput, "max-w-sm")} placeholder="Search company, name, email…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Panel>
          {q.isLoading ? (
            <div className="p-6 text-muted-foreground">Loading…</div>
          ) : rows.length === 0 ? (
            <EmptyState title="No demo requests here" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead className="bg-secondary text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-semibold">Company</th>
                    <th className="px-3.5 py-2 font-semibold">Contact</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Machines</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Est. /month</th>
                    <th className="px-3.5 py-2 font-semibold">Stage</th>
                    <th className="px-3.5 py-2 font-semibold">Follow-up</th>
                    <th className="px-3.5 py-2 font-semibold">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {rows.map((l) => {
                    const days = daysUntil(l.next_follow_up);
                    return (
                      <tr
                        key={l.id}
                        onClick={() => navigate({ to: "/hq/leads/$id", params: { id: l.id } })}
                        className={cn("cursor-pointer hover:bg-secondary", l.status === "new" && "bg-status-down-soft/40")}
                      >
                        <td className="px-3.5 py-2.5">
                          <Link to="/hq/leads/$id" params={{ id: l.id }} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                            {l.company}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {[l.country, l.language === "fr" ? "FR" : null].filter(Boolean).join(" · ")}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div>{l.name}</div>
                          <div className="text-xs text-muted-foreground">{l.role || l.email}</div>
                        </td>
                        <td className="num px-3.5 py-2.5 text-right">{l.machines ?? "—"}</td>
                        <td className="num px-3.5 py-2.5 text-right">{l.machines ? usd(monthlyPrice(l.machines)) : "—"}</td>
                        <td className="px-3.5 py-2.5"><LeadPill status={l.status} /></td>
                        <td className={cn("num px-3.5 py-2.5 text-xs", days != null && days <= 0 && !["won", "lost"].includes(l.status) && "font-semibold text-status-down")}>
                          {fmtDate(l.next_follow_up)}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-muted-foreground">{ago(l.created_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </PageBody>
    </>
  );
}
