import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EmptyState, PageBody, PageHeader, Panel } from "@/components/erp/erp";
import { fmtDate } from "@/components/hq/hq-ui";
import { hqActivity } from "@/lib/hq.functions";

export const Route = createFileRoute("/hq/activity")({ component: ActivityLog });

const LABEL: Record<string, string> = {
  "lead.update": "Updated a demo request",
  "lead.convert": "Created a pilot account",
  "customer.update": "Updated a customer account",
};

function ActivityLog() {
  const fn = useServerFn(hqActivity);
  const q = useQuery({ queryKey: ["hq-activity"], queryFn: () => fn() });
  return (
    <>
      <PageHeader crumbs={[{ label: "Karios HQ", to: "/hq" }]} title="Activity log" sub="Every action taken in Karios HQ, by whom and when" />
      <PageBody>
        <Panel>
          {q.isLoading ? (
            <div className="p-6 text-muted-foreground">Loading…</div>
          ) : !q.data?.length ? (
            <EmptyState title="No activity yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="bg-secondary text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-semibold">When</th>
                    <th className="px-3.5 py-2 font-semibold">Who</th>
                    <th className="px-3.5 py-2 font-semibold">Action</th>
                    <th className="px-3.5 py-2 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {q.data.map((e) => (
                    <tr key={e.id} className="align-top">
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-xs">{fmtDate(e.at, true)}</td>
                      <td className="px-3.5 py-2.5 text-xs">{e.actor_email}</td>
                      <td className="px-3.5 py-2.5">{LABEL[e.action] ?? e.action}</td>
                      <td className="max-w-md truncate px-3.5 py-2.5 font-mono text-[11px] text-muted-foreground">
                        {e.details ? JSON.stringify(e.details) : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </PageBody>
    </>
  );
}
