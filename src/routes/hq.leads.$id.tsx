import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Copy, Mail, Rocket } from "lucide-react";
import { toast } from "sonner";
import { Btn, Field, Fields, Modal, PageBody, PageHeader, Panel, PanelHeader } from "@/components/erp/erp";
import { LEAD_STATUS, LeadPill, fmtDate, hqInput } from "@/components/hq/hq-ui";
import { hqConvertLead, hqGetLead, hqUpdateLead } from "@/lib/hq.functions";
import { BASE_FEE, monthlyPrice, usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hq/leads/$id")({ component: LeadPage });

type Status = "new" | "contacted" | "demo_done" | "pilot" | "won" | "lost";
type LeadPatch = { status?: Status; notes?: string | null; next_follow_up?: string | null; lost_reason?: string | null; machines?: number | null };

function LeadPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const get = useServerFn(hqGetLead);
  const update = useServerFn(hqUpdateLead);
  const q = useQuery({ queryKey: ["hq-lead", id], queryFn: () => get({ data: { id } }) });
  const lead = q.data?.lead;

  const [notes, setNotes] = useState("");
  const [follow, setFollow] = useState("");
  const [lost, setLost] = useState("");
  const [machines, setMachines] = useState("");
  const [saving, setSaving] = useState(false);
  const [convert, setConvert] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setNotes(lead.notes ?? "");
    setFollow(lead.next_follow_up ?? "");
    setLost(lead.lost_reason ?? "");
    setMachines(lead.machines ? String(lead.machines) : "");
  }, [lead]);

  async function save(patch: LeadPatch, msg = "Saved") {
    setSaving(true);
    try {
      await update({ data: { id, ...patch } });
      await Promise.all([qc.invalidateQueries({ queryKey: ["hq-lead", id] }), qc.invalidateQueries({ queryKey: ["hq-leads"] }), qc.invalidateQueries({ queryKey: ["hq-overview"] })]);
      toast.success(msg);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (q.isLoading) return <div className="p-6 text-muted-foreground">Loading…</div>;
  if (!lead) return <div className="p-6 text-status-down">{(q.error as Error)?.message ?? "Request not found"}</div>;

  const m = Number(machines) || null;
  const firstName = lead.name.split(" ")[0];
  const fr = lead.language === "fr";
  const mailto = `mailto:${lead.email}?subject=${encodeURIComponent(
    fr ? `Votre demande de démo Karios — ${lead.company}` : `Your Karios demo request — ${lead.company}`,
  )}&body=${encodeURIComponent(
    fr
      ? `Bonjour ${firstName},\n\nMerci de votre intérêt pour Karios. Je serais heureux de vous montrer comment l'outil fonctionne sur votre propre cas.\n\nL'un de ces moments vous conviendrait-il pour un appel de 30 minutes ?\n- \n- \n\nCordialement,\n\nKarios\ncontact@karios.ca\nhttps://karios.ca/fr`
      : `Hi ${firstName},\n\nThank you for your interest in Karios. I would be glad to show you how it works on your own use case.\n\nWould one of these times work for a 30-minute call?\n- \n- \n\nBest regards,\n\nKarios\ncontact@karios.ca\nhttps://karios.ca`,
  )}`;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Karios HQ", to: "/hq" }, { label: "Demo requests", to: "/hq/leads" }]}
        title={lead.company}
        badge={<LeadPill status={lead.status} />}
        sub={`Received ${fmtDate(lead.created_at, true)}`}
        toolbar={
          <>
            <a href={mailto} className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-[13px] font-medium hover:bg-secondary">
              <Mail className="size-3.5" /> Reply by email
            </a>
            {q.data?.org ? (
              <Link to="/hq/customers/$id" params={{ id: q.data.org.id }} className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-[13px] font-semibold text-white">
                Open customer account
              </Link>
            ) : (
              <Btn variant="primary" onClick={() => setConvert(true)}>
                <Rocket className="size-3.5" /> Convert to pilot
              </Btn>
            )}
          </>
        }
      />
      <PageBody className="lg:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-4">
          <Panel>
            <PanelHeader title="Contact" />
            <Fields cols={2}>
              <Field label="Name">{lead.name}</Field>
              <Field label="Role">{lead.role || "—"}</Field>
              <Field label="Email">
                <span className="flex items-center gap-2">
                  <a href={`mailto:${lead.email}`} className="text-primary hover:underline">{lead.email}</a>
                  <button onClick={() => navigator.clipboard.writeText(lead.email).then(() => toast.success("Email copied"))} className="text-muted-foreground hover:text-foreground" aria-label="Copy email">
                    <Copy className="size-3.5" />
                  </button>
                </span>
              </Field>
              <Field label="Country">{lead.country || "—"}</Field>
              <Field label="Language">{lead.language === "fr" ? "French — reply in French" : "English"}</Field>
            </Fields>
            {lead.message && (
              <div className="border-t border-line-soft px-3.5 py-3">
                <div className="mb-1 text-[11px] text-muted-foreground">Their message</div>
                <p className="whitespace-pre-wrap">{lead.message}</p>
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Your notes" meta="Private, only visible in HQ" />
            <div className="p-3.5">
              <textarea
                className={cn(hqInput, "h-auto min-h-[180px] py-2 leading-relaxed")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={"Call notes, decision makers, current process, objections…"}
              />
              <div className="mt-2 flex justify-end">
                <Btn variant="primary" busy={saving} disabled={notes === (lead.notes ?? "")} onClick={() => save({ notes: notes || null }, "Notes saved")}>
                  Save notes
                </Btn>
              </div>
            </div>
          </Panel>
        </div>

        <div className="grid content-start gap-4">
          <Panel>
            <PanelHeader title="Stage" />
            <div className="grid grid-cols-2 gap-1.5 p-3.5">
              {(Object.keys(LEAD_STATUS) as Status[]).map((s) => (
                <button
                  key={s}
                  disabled={saving}
                  onClick={() => save({ status: s }, `Moved to ${LEAD_STATUS[s].label}`)}
                  className={cn(
                    "rounded border px-3 py-2 text-left text-[13px] font-medium transition",
                    lead.status === s ? "border-primary bg-accent text-accent-foreground" : "border-border hover:bg-secondary",
                  )}
                >
                  {LEAD_STATUS[s].label}
                </button>
              ))}
            </div>
            {lead.status === "lost" && (
              <div className="flex gap-2 border-t border-line-soft p-3.5">
                <input className={hqInput} value={lost} onChange={(e) => setLost(e.target.value)} placeholder="Why was it lost? (price, timing, competitor…)" />
                <Btn busy={saving} onClick={() => save({ lost_reason: lost || null })}>Save</Btn>
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Next follow-up" />
            <div className="flex flex-wrap gap-2 p-3.5">
              <input type="date" className={cn(hqInput, "w-auto")} value={follow} onChange={(e) => setFollow(e.target.value)} />
              <Btn busy={saving} onClick={() => save({ next_follow_up: follow || null }, follow ? "Follow-up planned" : "Follow-up cleared")}>Save</Btn>
              {[2, 7, 14].map((dd) => (
                <Btn
                  key={dd}
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const v = new Date(Date.now() + dd * 864e5).toISOString().slice(0, 10);
                    setFollow(v);
                    save({ next_follow_up: v }, "Follow-up planned");
                  }}
                >
                  +{dd} d
                </Btn>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Estimated deal" />
            <div className="p-3.5">
              <label className="text-[11px] text-muted-foreground">Machines</label>
              <div className="mt-1 flex gap-2">
                <input type="number" min={1} className={cn(hqInput, "w-28")} value={machines} onChange={(e) => setMachines(e.target.value)} />
                <Btn busy={saving} disabled={m === lead.machines} onClick={() => save({ machines: m })}>Update</Btn>
              </div>
              {m ? (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <div className="num text-2xl font-semibold">{usd(monthlyPrice(m))}</div>
                    <div className="text-xs text-muted-foreground">per month, annual billing</div>
                  </div>
                  <div>
                    <div className="num text-2xl font-semibold">{usd(monthlyPrice(m) * 12)}</div>
                    <div className="text-xs text-muted-foreground">per year</div>
                  </div>
                  {m > 200 && <div className="col-span-2 text-xs text-status-repair">Above 200 machines: tailored quote.</div>}
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">Enter the number of machines to estimate the price (base {usd(BASE_FEE)}/month).</p>
              )}
            </div>
          </Panel>
        </div>
      </PageBody>
      {convert && <ConvertModal lead={lead} onClose={() => setConvert(false)} />}
    </>
  );
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const TIMEZONES = ["America/Toronto", "America/Montreal", "America/Halifax", "America/Winnipeg", "America/Edmonton", "America/Vancouver", "America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/Paris", "Africa/Casablanca"];

function ConvertModal({ lead, onClose }: { lead: { id: string; company: string; email: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const run = useServerFn(hqConvertLead);
  const [company, setCompany] = useState(lead.company);
  const [slug, setSlug] = useState(slugify(lead.company));
  const [tz, setTz] = useState("America/Toronto");
  const [email, setEmail] = useState(lead.email);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ slug: string; adminEmail: string; password: string } | null>(null);

  async function submit() {
    setBusy(true);
    try {
      const r = await run({ data: { id: lead.id, companyName: company, slug, timezone: tz, adminEmail: email, pilotDays: days } });
      setDone(r);
      await Promise.all([qc.invalidateQueries({ queryKey: ["hq-lead", lead.id] }), qc.invalidateQueries({ queryKey: ["hq-overview"] }), qc.invalidateQueries({ queryKey: ["hq-leads"] })]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const site = typeof window !== "undefined" ? window.location.origin : "https://karios.ca";
    const text = `Your Karios pilot account is ready.\n\nSign in: ${site}/auth\nEmail: ${done.adminEmail}\nTemporary password: ${done.password}\nCompany code: ${done.slug}\n\nPlease change your password after your first sign-in.`;
    return (
      <Modal title="Pilot account created" onClose={onClose} footer={<Btn variant="primary" onClick={onClose}>Done</Btn>}>
        <p className="text-muted-foreground">Send these sign-in details to the customer. The password is shown only once.</p>
        <pre className="mt-3 whitespace-pre-wrap rounded border border-border bg-secondary p-3 font-mono text-[12px]">{text}</pre>
        <Btn className="mt-3" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Copied"))}>
          <Copy className="size-3.5" /> Copy
        </Btn>
      </Modal>
    );
  }

  return (
    <Modal
      title="Convert to pilot"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" busy={busy} onClick={submit}>Create the pilot account</Btn>
        </>
      }
    >
      <p className="mb-4 text-muted-foreground">
        Creates the customer's company in Karios with its first admin account, and starts the pilot countdown.
      </p>
      <div className="grid gap-3">
        <label className="grid gap-1">
          <span className="text-[11px] text-muted-foreground">Company name</span>
          <input className={hqInput} value={company} onChange={(e) => setCompany(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] text-muted-foreground">Company code (used on shop-floor devices)</span>
          <input className={cn(hqInput, "font-mono")} value={slug} onChange={(e) => setSlug(slugify(e.target.value))} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1">
            <span className="text-[11px] text-muted-foreground">Time zone</span>
            <select className={hqInput} value={tz} onChange={(e) => setTz(e.target.value)}>
              {TIMEZONES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-[11px] text-muted-foreground">Pilot length (days)</span>
            <input type="number" min={7} max={120} className={hqInput} value={days} onChange={(e) => setDays(Number(e.target.value) || 30)} />
          </label>
        </div>
        <label className="grid gap-1">
          <span className="text-[11px] text-muted-foreground">Customer admin email</span>
          <input type="email" className={hqInput} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>
    </Modal>
  );
}
