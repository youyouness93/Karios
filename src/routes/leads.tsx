import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { listDemoRequests } from "@/lib/demo-requests.functions";

// Platform owner view of demo requests from karios.ca/demo.
// Access: signed-in users whose email is listed in PLATFORM_ADMIN_EMAILS.
export const Route = createFileRoute("/leads")({
  head: () => ({ meta: [{ title: "Demo requests — Karios" }, { name: "robots", content: "noindex" }] }),
  component: Leads,
});

function Leads() {
  const q = useQuery({ queryKey: ["demo-requests"], queryFn: () => listDemoRequests(), retry: false });
  return (
    <div className="mx-auto max-w-6xl p-6">
      <h1 className="text-xl font-semibold">Demo requests</h1>
      {q.isLoading && <p className="mt-4 text-muted-foreground">Loading…</p>}
      {q.error && <p className="mt-4 text-status-down">You don't have access to this page.</p>}
      {q.data && (
        <div className="mt-5 overflow-x-auto rounded-md border border-border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                {["Date", "Name", "Company", "Email", "Role", "Machines", "Country", "Message"].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {q.data.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="num whitespace-nowrap px-3 py-2">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="px-3 py-2">{r.name}</td>
                  <td className="px-3 py-2">{r.company}</td>
                  <td className="px-3 py-2"><a className="text-primary underline" href={`mailto:${r.email}`}>{r.email}</a></td>
                  <td className="px-3 py-2">{r.role}</td>
                  <td className="num px-3 py-2">{r.machines}</td>
                  <td className="px-3 py-2">{r.country}</td>
                  <td className="max-w-sm whitespace-pre-wrap px-3 py-2">{r.message}</td>
                </tr>
              ))}
              {q.data.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">No requests yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
