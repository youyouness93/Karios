import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSheetId, saveSheetId, syncToSheet } from "@/lib/sheets-sync.functions";
import {
  listMachinesAdmin,
  setMachinePin,
  renameMachine,
  setMachineAreas,
  listTechniciansAdmin,
  setTechnicianPin,
  ensureAllTechnicianAccounts,
  listAdmins,
  createAdmin,
  revokeAdmin,
  resetAdminPassword,
} from "@/lib/auth.functions";
import {
  getMachineAreas,
  MACHINE_AREAS_SHEARS,
  MACHINE_AREAS_TWIN_MASTER,
  MACHINE_AREAS_BARWISER,
  type MachineCategory,
  categoriesOf,
  categoryKey,
  KNOWN_CATEGORIES,
} from "@/lib/andon";
import {
  fetchLicenseTypes,
  createLicenseType,
  updateLicenseType,
  deleteLicenseType,
  type LicenseType,
} from "@/lib/licenses";
import { getKioskPinAdmin, setKioskPin } from "@/lib/kiosk.functions";
import {
  listStationsAdmin,
  createStation,
  updateStation,
  deleteStation,
  createMachineAdmin,
  assignMachineStation,
  deleteMachineAdmin,
  listAllMachinesAdmin,
} from "@/lib/stations.functions";
import { AdminPushToggle } from "@/components/admin/AdminPushToggle";
import {
  listExecutiveAccounts,
  createExecutiveAccount,
  revokeExecutiveAccount,
} from "@/lib/executive.functions";
import { orgTz, currentOrg, setCurrentOrg } from "@/lib/current-org";
import { updateMyOrganization } from "@/lib/auth.functions";
import { getIntegrationsAdmin, setMaintainxApiKey } from "@/lib/org-settings.functions";

const TABS = [
  { key: "company", label: "Company" },
  { key: "equipment", label: "Equipment" },
  { key: "people", label: "People" },
  { key: "stations", label: "Stations" },
  { key: "system", label: "System" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const TAB_KEYS: readonly string[] = TABS.map((t) => t.key);

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { tab?: TabKey } => {
    const tab = search.tab;
    return typeof tab === "string" && TAB_KEYS.includes(tab) ? { tab: tab as TabKey } : {};
  },
  head: () => ({ meta: [{ title: "Settings — Karios" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const [sheetId, setSheetId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const sync = useServerFn(syncToSheet);
  const load = useServerFn(getSheetId);
  const save = useServerFn(saveSheetId);

  useEffect(() => {
    load()
      .then((r) => setSheetId(r.sheetId ?? ""))
      .catch(() => setSheetId(""))
      .finally(() => setLoading(false));
  }, [load]);

  async function onSave() {
    setSaving(true);
    setMsg(null);
    try {
      await save({ data: { sheetId: sheetId.trim() } });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
      setSaving(false);
      return;
    }
    const res = await sync();
    if (res.ok) setMsg({ kind: "ok", text: `Saved & synced (${res.machines} machines, ${res.history} history rows).` });
    else setMsg({ kind: "err", text: `Saved, but sync failed: ${res.error}` });
    setSaving(false);
  }


  const { tab } = Route.useSearch();
  const activeTab: TabKey = tab ?? "company";

  return (
    <div className="min-h-screen p-4 sm:p-8 max-w-3xl mx-auto flex flex-col gap-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-wider">Settings</h1>
      </header>

      <nav className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {TABS.map((t) => (
          <Link
            key={t.key}
            to="/settings"
            search={{ tab: t.key }}
            className={`rounded-md px-3.5 py-1.5 text-sm font-bold transition-colors ${
              activeTab === t.key
                ? "bg-primary text-primary-foreground"
                : "text-foreground/70 hover:bg-accent hover:text-foreground"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {activeTab === "company" && (
        <>
          <CompanySection />
          <MaintainxSection />
        </>
      )}

      {activeTab === "equipment" && (
        <>
          <MachinesPinSection />
          <LicenseTypesSection />
        </>
      )}

      {activeTab === "people" && (
        <>
          <AdminsSection />
          <ExecutivesSection />
          <TechnicianAccountsSection />
        </>
      )}

      {activeTab === "stations" && <StationsSection />}

      {activeTab === "system" && (
        <>
          <AdminPushToggle />
          <KioskSection />

          <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
            <h2 className="text-xl font-bold">Google Sheets sync</h2>
            <ol className="text-sm text-muted-foreground list-decimal pl-5 space-y-1">
              <li>Create a Google Sheet in your Drive.</li>
              <li>Rename the first tab to <code className="font-mono">Machines</code> and add a second tab named <code className="font-mono">History</code>.</li>
              <li>Share it with the Google account connected to this app (Editor access).</li>
              <li>Copy the ID from the URL: <code className="font-mono">docs.google.com/spreadsheets/d/<b>ID</b>/edit</code>.</li>
              <li>Paste it below and click Save. The sheet will refresh on every breakdown / ack / close.</li>
            </ol>
            <SheetsAvailability />

            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">Sheet ID</span>
              <input
                value={sheetId}
                onChange={(e) => setSheetId(e.target.value)}
                disabled={loading}
                placeholder="1AbCdEfGhIjKlMnOpQrStUvWxYz..."
                className="bg-secondary border border-border rounded-md px-3 py-2 font-mono text-sm"
              />
            </label>

            <button
              onClick={onSave}
              disabled={loading || saving}
              className="self-start px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save & sync now"}
            </button>

            {msg && (
              <div className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>
                {msg.text}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function ExecutivesSection() {
  const listFn = useServerFn(listExecutiveAccounts);
  const createFn = useServerFn(createExecutiveAccount);
  const revokeFn = useServerFn(revokeExecutiveAccount);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listExecutiveAccounts>>>([]);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const reload = useCallback(() => {
    listFn()
      .then(setRows)
      .catch(() => setRows([]));
  }, [listFn]);

  useEffect(() => { reload(); }, [reload]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await createFn({ data: { email: email.trim(), password, fullName: fullName.trim() || undefined } });
      setMsg({ kind: "ok", text: r.created ? "Executive account created." : "Existing account updated & granted executive access." });
      setEmail(""); setPassword(""); setFullName("");
      reload();
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold">Executive accounts</h2>
        <p className="text-sm text-muted-foreground">
          Read-only CEO portal at <span className="font-mono">/executive</span>: KPIs, live plant pulse and section performance. No controls.
        </p>
      </div>

      <form onSubmit={onCreate} className="grid gap-2 sm:grid-cols-4">
        <input
          type="text" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)}
          className="rounded-md border border-border bg-secondary px-3 py-2 text-sm"
        />
        <input
          type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="rounded-md border border-border bg-secondary px-3 py-2 text-sm"
        />
        <input
          type="password" required minLength={8} placeholder="Password (8+)" value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-md border border-border bg-secondary px-3 py-2 text-sm"
        />
        <button
          type="submit" disabled={busy}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Saving…" : "Grant access"}
        </button>
      </form>

      {msg && (
        <div className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>{msg.text}</div>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No executive accounts yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.userId} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div>
                <div className="font-semibold">{r.fullName ?? r.email}</div>
                <div className="text-xs text-muted-foreground">
                  {r.email} · last sign-in {r.lastSignInAt ? new Date(r.lastSignInAt).toLocaleString("en-CA", { timeZone: orgTz() }) : "never"}
                </div>
              </div>
              <button
                onClick={async () => { await revokeFn({ data: { userId: r.userId } }); reload(); }}
                className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent"
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MachinesPinSection() {
  const listFn = useServerFn(listMachinesAdmin);
  const setPinFn = useServerFn(setMachinePin);
  const renameFn = useServerFn(renameMachine);
  const saveAreasFn = useServerFn(setMachineAreas);
  const qc = useQueryClient();
  const { data: machines, isLoading, error } = useQuery({
    queryKey: ["admin-machines"],
    queryFn: () => listFn(),
  });
  const [reveal, setReveal] = useState<Record<number, boolean>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [areasOpen, setAreasOpen] = useState<number | null>(null);
  const [draftAreas, setDraftAreas] = useState<Record<number, string[]>>({});
  const [areaInput, setAreaInput] = useState("");

  type AdminMachine = { id: number; name: string; category: string; pin: string | null; areas: string[] | null };

  function openAreas(m: AdminMachine) {
    setAreasOpen(m.id);
    setDraftAreas((d) => ({
      ...d,
      [m.id]:
        (m.areas && m.areas.length
          ? m.areas
          : getMachineAreas({ name: m.name, category: m.category as MachineCategory, areas: m.areas })) ?? [],
    }));
    setAreaInput("");
  }

  function addArea(machineId: number) {
    const a = areaInput.trim();
    if (!a) return;
    setDraftAreas((d) => {
      const cur = d[machineId] ?? [];
      if (cur.some((x) => x.toLowerCase() === a.toLowerCase())) return d;
      return { ...d, [machineId]: [...cur, a] };
    });
    setAreaInput("");
  }

  async function saveAreas(machineId: number) {
    setBusy(machineId);
    setMsg(null);
    try {
      await saveAreasFn({ data: { machineId, areas: draftAreas[machineId] ?? [] } });
      setAreasOpen(null);
      qc.invalidateQueries({ queryKey: ["admin-machines"] });
      qc.invalidateQueries({ queryKey: ["machines"] });
      setMsg(`Areas updated for machine #${machineId}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function regenerate(machineId: number) {
    setBusy(machineId);
    setMsg(null);
    try {
      const { pin } = await setPinFn({ data: { machineId } });
      setReveal((r) => ({ ...r, [machineId]: true }));
      setMsg(`New PIN for machine #${machineId}: ${pin}`);
      qc.invalidateQueries({ queryKey: ["admin-machines"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function setManual(machineId: number) {
    const pin = window.prompt("Enter 6-digit PIN");
    if (!pin) return;
    if (!/^[0-9]{6}$/.test(pin)) {
      setMsg("PIN must be exactly 6 digits");
      return;
    }
    setBusy(machineId);
    setMsg(null);
    try {
      await setPinFn({ data: { machineId, pin } });
      setMsg(`PIN updated for machine #${machineId}`);
      qc.invalidateQueries({ queryKey: ["admin-machines"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function saveName(machineId: number) {
    const name = editName.trim();
    if (!name) return;
    setBusy(machineId);
    try {
      await renameFn({ data: { machineId, name } });
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin-machines"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <h2 className="text-xl font-bold">Machines</h2>
      <p className="text-sm text-muted-foreground">
        Each machine station signs in with its 6-digit PIN. Regenerate a PIN if it gets exposed. The Areas list
        controls the zone options shown when declaring or closing a breakdown — machines without a configured list
        keep their built-in defaults.
      </p>

      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {msg && <p className="text-sm">{msg}</p>}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading machines…</p>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {(machines ?? []).map((m: AdminMachine) => {
            const shown = reveal[m.id];
            const draft = draftAreas[m.id] ?? [];
            return (
              <div key={m.id} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    {editing === m.id ? (
                      <div className="flex gap-2">
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="rounded-md border border-border bg-secondary px-2 py-1 text-sm flex-1"
                        />
                        <button
                          onClick={() => saveName(m.id)}
                          disabled={busy === m.id}
                          className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1 disabled:opacity-50"
                        >
                          Save
                        </button>
                        <button onClick={() => setEditing(null)} className="text-xs px-2">
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div className="font-semibold truncate">{m.name}</div>
                        <div className="text-xs text-muted-foreground">
                          #{m.id} · {m.category}
                          {areasOpen !== m.id &&
                            (m.areas && m.areas.length
                              ? ` · ${m.areas.length} area${m.areas.length === 1 ? "" : "s"} configured`
                              : " · default areas")}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="font-mono text-base tracking-widest tabular-nums min-w-[6ch] text-center">
                    {m.pin ? (shown ? m.pin : "••••••") : <span className="text-xs text-muted-foreground">no PIN</span>}
                  </div>

                  <div className="flex flex-wrap gap-2 items-center">
                    {m.pin && (
                      <button
                        onClick={() => setReveal((r) => ({ ...r, [m.id]: !r[m.id] }))}
                        className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent"
                      >
                        {shown ? "Hide" : "Show"}
                      </button>
                    )}
                    {m.pin && shown && (
                      <button
                        onClick={() => navigator.clipboard?.writeText(m.pin!)}
                        className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent"
                      >
                        Copy
                      </button>
                    )}
                    <button
                      onClick={() => regenerate(m.id)}
                      disabled={busy === m.id}
                      className="text-xs rounded-md bg-primary text-primary-foreground px-2 py-1 disabled:opacity-50"
                    >
                      Regenerate
                    </button>
                    <button
                      onClick={() => setManual(m.id)}
                      disabled={busy === m.id}
                      className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent disabled:opacity-50"
                    >
                      Set manually
                    </button>
                    {editing !== m.id && (
                      <button
                        onClick={() => {
                          setEditing(m.id);
                          setEditName(m.name);
                        }}
                        className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent"
                      >
                        Rename
                      </button>
                    )}
                    <button
                      onClick={() => (areasOpen === m.id ? setAreasOpen(null) : openAreas(m))}
                      disabled={busy === m.id}
                      className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent disabled:opacity-50"
                    >
                      {areasOpen === m.id ? "Close areas" : "Areas"}
                    </button>
                  </div>
                </div>

                {areasOpen === m.id && (
                  <div className="mt-3 rounded-lg border border-border p-3 flex flex-col gap-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Areas for breakdown reports
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.length === 0 && (
                        <span className="text-xs text-muted-foreground">
                          No areas yet — add some below or copy a default list.
                        </span>
                      )}
                      {draft.map((a, i) => (
                        <span
                          key={`${a}-${i}`}
                          className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs"
                        >
                          {a}
                          <button
                            onClick={() => setDraftAreas((d) => ({ ...d, [m.id]: draft.filter((_, j) => j !== i) }))}
                            className="text-muted-foreground hover:text-foreground"
                            aria-label={`Remove ${a}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={areaInput}
                        onChange={(e) => setAreaInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addArea(m.id);
                          }
                        }}
                        placeholder="Add an area (e.g. Cutter)"
                        className="rounded-md border border-border bg-secondary px-2 py-1 text-sm flex-1"
                      />
                      <button
                        onClick={() => addArea(m.id)}
                        className="text-xs rounded-md border border-border px-3 py-1 hover:bg-accent"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 items-center text-xs">
                      <span className="text-muted-foreground">Copy a default list:</span>
                      <button
                        onClick={() => setDraftAreas((d) => ({ ...d, [m.id]: [...MACHINE_AREAS_SHEARS] }))}
                        className="rounded-md border border-border px-2 py-0.5 hover:bg-accent"
                      >
                        Shears
                      </button>
                      <button
                        onClick={() => setDraftAreas((d) => ({ ...d, [m.id]: [...MACHINE_AREAS_TWIN_MASTER] }))}
                        className="rounded-md border border-border px-2 py-0.5 hover:bg-accent"
                      >
                        Twin Master
                      </button>
                      <button
                        onClick={() => setDraftAreas((d) => ({ ...d, [m.id]: [...MACHINE_AREAS_BARWISER] }))}
                        className="rounded-md border border-border px-2 py-0.5 hover:bg-accent"
                      >
                        Barwiser
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => saveAreas(m.id)}
                        disabled={busy === m.id}
                        className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1 disabled:opacity-50"
                      >
                        Save areas
                      </button>
                      <button onClick={() => setAreasOpen(null)} className="text-xs px-2 py-1">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function TechnicianAccountsSection() {
  const listFn = useServerFn(listTechniciansAdmin);
  const setPinFn = useServerFn(setTechnicianPin);
  const ensureAllFn = useServerFn(ensureAllTechnicianAccounts);
  const qc = useQueryClient();
  const { data: techs, isLoading, error } = useQuery({
    queryKey: ["admin-technicians"],
    queryFn: () => listFn(),
  });
  const [reveal, setReveal] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function regenerate(id: string) {
    setBusy(id);
    setMsg(null);
    try {
      const { pin } = await setPinFn({ data: { technicianId: id } });
      setReveal((r) => ({ ...r, [id]: pin }));
      qc.invalidateQueries({ queryKey: ["admin-technicians"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }
  async function setManual(id: string) {
    const pin = window.prompt("Enter 6-digit PIN");
    if (!pin) return;
    if (!/^[0-9]{6}$/.test(pin)) {
      setMsg("PIN must be exactly 6 digits");
      return;
    }
    setBusy(id);
    setMsg(null);
    try {
      await setPinFn({ data: { technicianId: id, pin } });
      setReveal((r) => ({ ...r, [id]: pin }));
      qc.invalidateQueries({ queryKey: ["admin-technicians"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }
  async function generateMissing() {
    setBusy("__all__");
    setMsg(null);
    try {
      const { created } = await ensureAllFn();
      const map: Record<string, string> = {};
      created.forEach((c: { technicianId: string; pin: string }) => (map[c.technicianId] = c.pin));
      setReveal((r) => ({ ...r, ...map }));
      setMsg(`Created ${created.length} account(s).`);
      qc.invalidateQueries({ queryKey: ["admin-technicians"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Technician accounts</h2>
        <button
          onClick={generateMissing}
          disabled={busy === "__all__"}
          className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1.5 font-semibold disabled:opacity-50"
        >
          {busy === "__all__" ? "Working…" : "Generate missing accounts"}
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        Technicians sign in with their name and a 6-digit PIN. Generated PINs are shown only once — copy and share them securely.
      </p>
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {msg && <p className="text-sm">{msg}</p>}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading technicians…</p>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {(techs ?? []).map((t: { id: string; name: string; employee_id: string | null; specialty: string | null; auth_user_id: string | null }) => {
            const pin = reveal[t.id];
            return (
              <div key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{t.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {t.employee_id ?? "no employee ID"}
                    {t.specialty ? ` · ${t.specialty}` : ""}
                    {t.auth_user_id ? " · account ✓" : " · no account"}
                  </div>
                </div>
                <div className="font-mono text-base tracking-widest tabular-nums min-w-[7ch] text-center">
                  {pin ? pin : t.auth_user_id ? "••••••" : <span className="text-xs text-muted-foreground">no PIN</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {pin && (
                    <button
                      onClick={() => navigator.clipboard?.writeText(pin)}
                      className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent"
                    >
                      Copy
                    </button>
                  )}
                  <button
                    onClick={() => regenerate(t.id)}
                    disabled={busy === t.id}
                    className="text-xs rounded-md bg-primary text-primary-foreground px-2 py-1 disabled:opacity-50"
                  >
                    {t.auth_user_id ? "Regenerate PIN" : "Create account"}
                  </button>
                  <button
                    onClick={() => setManual(t.id)}
                    disabled={busy === t.id}
                    className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent disabled:opacity-50"
                  >
                    Set manually
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function LicenseTypesSection() {
  const qc = useQueryClient();
  const { data: types, isLoading } = useQuery({
    queryKey: ["license-types-all"],
    queryFn: () => fetchLicenseTypes(false),
  });
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  function refresh() {
    qc.invalidateQueries({ queryKey: ["license-types-all"] });
    qc.invalidateQueries({ queryKey: ["license-types-active"] });
  }

  async function add() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setMsg(null);
    try {
      await createLicenseType(name);
      setNewName("");
      refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggleActive(t: LicenseType) {
    await updateLicenseType(t.id, { active: !t.active });
    refresh();
  }
  async function saveRename(t: LicenseType) {
    const name = editName.trim();
    if (!name) return;
    await updateLicenseType(t.id, { name });
    setEditingId(null);
    refresh();
  }
  async function remove(t: LicenseType) {
    if (!confirm(`Delete "${t.name}"? Existing technician records for this license will also be removed.`)) return;
    await deleteLicenseType(t.id);
    refresh();
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <h2 className="text-xl font-bold">License types</h2>
      <p className="text-sm text-muted-foreground">
        Manage the list of certifications/licenses technicians can track (Forklift, Genie, Work at Height, etc.).
      </p>

      <div className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New license name"
          className="flex-1 bg-secondary border border-border rounded-md px-3 py-2 text-sm"
        />
        <button
          onClick={add}
          disabled={busy || !newName.trim()}
          className="text-sm rounded-md bg-primary text-primary-foreground px-4 py-2 font-semibold disabled:opacity-50"
        >
          Add
        </button>
      </div>
      {msg && <p className="text-sm text-destructive">{msg}</p>}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {(types ?? []).map((t) => (
            <div key={t.id} className="flex items-center gap-2 py-2">
              {editingId === t.id ? (
                <>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="flex-1 bg-secondary border border-border rounded-md px-2 py-1 text-sm"
                  />
                  <button onClick={() => saveRename(t)} className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1">
                    Save
                  </button>
                  <button onClick={() => setEditingId(null)} className="text-xs px-2">
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className={`flex-1 font-medium ${t.active ? "" : "text-muted-foreground line-through"}`}>{t.name}</span>
                  <button
                    onClick={() => toggleActive(t)}
                    className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent"
                  >
                    {t.active ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    onClick={() => {
                      setEditingId(t.id);
                      setEditName(t.name);
                    }}
                    className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent"
                  >
                    Rename
                  </button>
                  <button
                    onClick={() => remove(t)}
                    className="text-xs rounded-md border border-destructive/40 text-destructive px-2 py-1 hover:bg-destructive/10"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function KioskSection() {
  const loadPin = useServerFn(getKioskPinAdmin);
  const savePin = useServerFn(setKioskPin);
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [reveal, setReveal] = useState(false);
  const kioskUrl = typeof window !== "undefined" ? `${window.location.origin}/kiosk` : "/kiosk";

  useEffect(() => {
    loadPin()
      .then((r) => setPin(r.pin ?? ""))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [loadPin]);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await savePin({ data: { pin } });
      setMsg({ kind: "ok", text: "Kiosk PIN saved." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Kiosk mode</h2>
        <a
          href="/kiosk"
          target="_blank"
          rel="noreferrer"
          className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1.5 font-semibold"
        >
          Open kiosk →
        </a>
      </div>
      <p className="text-sm text-muted-foreground">
        Read-only live view of every machine, grouped by category. Open it on a wall display.
        Protected by a shared PIN (4–6 digits).
      </p>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">Kiosk PIN</span>
        <div className="flex gap-2">
          <input
            type={reveal ? "text" : "password"}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            disabled={loading}
            placeholder="4–6 digits"
            className="flex-1 bg-secondary border border-border rounded-md px-3 py-2 font-mono tracking-widest"
          />
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            className="text-xs rounded-md border border-border px-3 hover:bg-accent"
          >
            {reveal ? "Hide" : "Show"}
          </button>
        </div>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={save}
          disabled={busy || loading || !/^[0-9]{4,6}$/.test(pin)}
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save PIN"}
        </button>
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(kioskUrl)}
          className="px-3 py-2 rounded-md border border-border text-sm hover:bg-accent"
        >
          Copy kiosk URL
        </button>
      </div>

      {msg && (
        <div className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>
          {msg.text}
        </div>
      )}
    </section>
  );
}


function AdminsSection() {
  const listFn = useServerFn(listAdmins);
  const createFn = useServerFn(createAdmin);
  const revokeFn = useServerFn(revokeAdmin);
  const resetFn = useServerFn(resetAdminPassword);
  const qc = useQueryClient();
  const { data: admins, isLoading, error } = useQuery({
    queryKey: ["admin-admins"],
    queryFn: () => listFn(),
  });
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["admin-admins"] });
  }

  async function onCreate() {
    const email = newEmail.trim().toLowerCase();
    if (!email || newPassword.length < 8) {
      setMsg({ kind: "err", text: "Email required and password must be at least 8 characters." });
      return;
    }
    setBusy("__create__");
    setMsg(null);
    try {
      await createFn({ data: { email, password: newPassword } });
      setNewEmail("");
      setNewPassword("");
      setMsg({ kind: "ok", text: `Admin ${email} created.` });
      refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function onRevoke(userId: string, email: string) {
    if (!window.confirm(`Revoke admin access for ${email}?`)) return;
    setBusy(userId);
    setMsg(null);
    try {
      await revokeFn({ data: { userId } });
      setMsg({ kind: "ok", text: `Revoked admin from ${email}.` });
      refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function onReset(userId: string, email: string) {
    const password = window.prompt(`New password for ${email} (min 8 chars):`);
    if (!password) return;
    if (password.length < 8) {
      setMsg({ kind: "err", text: "Password must be at least 8 characters." });
      return;
    }
    setBusy(userId);
    setMsg(null);
    try {
      await resetFn({ data: { userId, password } });
      setMsg({ kind: "ok", text: `Password reset for ${email}.` });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <h2 className="text-xl font-bold">Admins</h2>
      <p className="text-sm text-muted-foreground">
        Admins have full access to settings, machines, technicians, and the dashboard. You cannot revoke your own access or remove the last admin.
      </p>

      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {msg && (
        <p className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>{msg.text}</p>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading admins…</p>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {(admins ?? []).map((a) => (
            <div key={a.userId} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">
                  {a.email} {a.isSelf && <span className="text-xs text-muted-foreground">(you)</span>}
                </div>
                <div className="text-xs text-muted-foreground">
                  Added {new Date(a.createdAt).toLocaleDateString()}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onReset(a.userId, a.email)}
                  disabled={busy === a.userId}
                  className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent disabled:opacity-50"
                >
                  Reset password
                </button>
                <button
                  onClick={() => onRevoke(a.userId, a.email)}
                  disabled={busy === a.userId || a.isSelf}
                  className="text-xs rounded-md border border-destructive text-destructive px-2 py-1 hover:bg-destructive/10 disabled:opacity-30"
                  title={a.isSelf ? "You cannot revoke your own access" : "Revoke admin"}
                >
                  Revoke
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-border pt-4 flex flex-col gap-3">
        <h3 className="font-semibold text-sm uppercase tracking-wide">Create new admin</h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="admin@example.com"
            className="bg-secondary border border-border rounded-md px-3 py-2 text-sm flex-1 min-w-[200px]"
          />
          <input
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Initial password (min 8)"
            className="bg-secondary border border-border rounded-md px-3 py-2 text-sm flex-1 min-w-[200px] font-mono"
          />
          <button
            onClick={onCreate}
            disabled={busy === "__create__"}
            className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
          >
            {busy === "__create__" ? "Creating…" : "Create admin"}
          </button>
        </div>
      </div>

    </section>
  );
}

function StationsSection() {
  const listFn = useServerFn(listStationsAdmin);
  const listMachinesFn = useServerFn(listAllMachinesAdmin);
  const createFn = useServerFn(createStation);
  const updateFn = useServerFn(updateStation);
  const deleteFn = useServerFn(deleteStation);
  const createMachineFn = useServerFn(createMachineAdmin);
  const assignFn = useServerFn(assignMachineStation);
  const deleteMachineFn = useServerFn(deleteMachineAdmin);
  const qc = useQueryClient();

  const { data: stations } = useQuery({ queryKey: ["admin-stations"], queryFn: () => listFn() });
  const { data: machines } = useQuery({ queryKey: ["admin-all-machines"], queryFn: () => listMachinesFn() });

  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newPin, setNewPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [reveal, setReveal] = useState<Record<string, boolean>>({});

  const [mName, setMName] = useState("");
  const [mCategory, setMCategory] = useState("other");
  const [mType, setMType] = useState("");
  const [mStation, setMStation] = useState<string>("");

  async function onCreateStation() {
    setMsg(null);
    try {
      await createFn({ data: { code: newCode.trim(), name: newName.trim(), pin: newPin } });
      setNewCode(""); setNewName(""); setNewPin("");
      qc.invalidateQueries({ queryKey: ["admin-stations"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }

  async function onEditStation(id: string, patch: { code?: string; name?: string; pin?: string }) {
    setMsg(null);
    try {
      await updateFn({ data: { id, ...patch } });
      qc.invalidateQueries({ queryKey: ["admin-stations"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }

  async function onDeleteStation(id: string) {
    if (!window.confirm("Delete this station? Machines will become unassigned.")) return;
    try {
      await deleteFn({ data: { id } });
      qc.invalidateQueries({ queryKey: ["admin-stations"] });
      qc.invalidateQueries({ queryKey: ["admin-all-machines"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }

  async function onCreateMachine() {
    setMsg(null);
    if (!mName.trim()) { setMsg("Machine name required"); return; }
    try {
      await createMachineFn({ data: {
        name: mName.trim(), category: categoryKey(mCategory),
        machineType: mType.trim() || null,
        stationId: mStation || null,
      } });
      setMName(""); setMType("");
      qc.invalidateQueries({ queryKey: ["admin-all-machines"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }

  async function onAssign(machineId: number, stationId: string | null) {
    try {
      await assignFn({ data: { machineId, stationId } });
      qc.invalidateQueries({ queryKey: ["admin-all-machines"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }

  async function onDeleteMachine(machineId: number) {
    if (!window.confirm("Delete this machine? Repair history will be preserved.")) return;
    try {
      await deleteMachineFn({ data: { machineId } });
      qc.invalidateQueries({ queryKey: ["admin-all-machines"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold">Stations & Machines</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Stations are zone boards (e.g. 305) that the team leader unlocks with a PIN to declare breakdowns on the machines assigned to them.
        </p>
      </div>

      {msg && <p className="text-sm text-destructive">{msg}</p>}

      {/* Stations list */}
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold text-sm uppercase tracking-wide">Stations</h3>
        {(stations ?? []).length === 0 && <p className="text-sm text-muted-foreground">No stations yet.</p>}
        {(stations ?? []).map((s) => {
          const shown = reveal[s.id];
          return (
            <div key={s.id} className="rounded-md border border-border p-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <div className="font-black uppercase tracking-widest">{s.code}</div>
                <div className="text-sm text-muted-foreground">{s.name}</div>
                <a href={`/station/${encodeURIComponent(currentOrg()?.slug ?? "")}/${encodeURIComponent(s.code)}`} className="text-xs text-primary underline">Open station →</a>
              </div>
              <div className="font-mono text-sm tabular-nums min-w-[6ch] text-center">
                {shown ? s.pin : "••••"}
                <button onClick={() => setReveal((r) => ({ ...r, [s.id]: !r[s.id] }))} className="ml-2 text-xs underline">{shown ? "hide" : "show"}</button>
              </div>
              <button
                onClick={() => {
                  const p = window.prompt("New PIN (4-6 digits)", s.pin);
                  if (p && /^[0-9]{4,6}$/.test(p)) onEditStation(s.id, { pin: p });
                }}
                className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent">Change PIN</button>
              <button
                onClick={() => {
                  const n = window.prompt("Rename station", s.name);
                  if (n && n.trim()) onEditStation(s.id, { name: n.trim() });
                }}
                className="text-xs rounded-md border border-border px-2 py-1 hover:bg-accent">Rename</button>
              <button onClick={() => onDeleteStation(s.id)} className="text-xs rounded-md border border-destructive text-destructive px-2 py-1 hover:bg-destructive/10">Delete</button>
            </div>
          );
        })}

        <div className="border-t border-border pt-3 flex flex-wrap gap-2 items-end">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold">Code</span>
            <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="305" className="bg-secondary border border-border rounded-md px-2 py-1 text-sm w-24" />
          </label>
          <label className="flex flex-col gap-1 text-xs flex-1 min-w-[180px]">
            <span className="font-semibold">Name</span>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Bay 305 — East benders" className="bg-secondary border border-border rounded-md px-2 py-1 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold">PIN</span>
            <input value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))} maxLength={6} inputMode="numeric" placeholder="4-6 digits" className="bg-secondary border border-border rounded-md px-2 py-1 text-sm font-mono w-28" />
          </label>
          <button onClick={onCreateStation} disabled={!newCode || !newName || !/^[0-9]{4,6}$/.test(newPin)} className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
            Add station
          </button>
        </div>
      </div>

      {/* Machines */}
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold text-sm uppercase tracking-wide">Machines</h3>

        <div className="rounded-md border border-border p-3 flex flex-wrap gap-2 items-end">
          <label className="flex flex-col gap-1 text-xs flex-1 min-w-[180px]">
            <span className="font-semibold">Name</span>
            <input value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Bender #1" className="bg-secondary border border-border rounded-md px-2 py-1 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold">Category</span>
            <input
              list="karios-categories"
              value={mCategory}
              onChange={(e) => setMCategory(e.target.value)}
              placeholder="e.g. Presses"
              className="bg-secondary border border-border rounded-md px-2 py-1 text-sm"
            />
            <datalist id="karios-categories">
              {categoriesOf([...(machines ?? []), ...KNOWN_CATEGORIES.map((c) => ({ category: c.key }))]).map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold">Type label</span>
            <input value={mType} onChange={(e) => setMType(e.target.value)} placeholder="e.g. Twin Master" className="bg-secondary border border-border rounded-md px-2 py-1 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold">Station</span>
            <select value={mStation} onChange={(e) => setMStation(e.target.value)} className="bg-secondary border border-border rounded-md px-2 py-1 text-sm">
              <option value="">— none —</option>
              {(stations ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
            </select>
          </label>
          <button onClick={onCreateMachine} className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-semibold">
            Add machine
          </button>
        </div>

        <div className="flex flex-col divide-y divide-border text-sm">
          {(machines ?? []).map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-3 py-2">
              <div className="flex-1 min-w-[180px]">
                <div className="font-semibold">{m.name}</div>
                <div className="text-xs text-muted-foreground">#{m.id} · {m.category}{m.machine_type ? ` · ${m.machine_type}` : ""} · {m.status}</div>
              </div>
              <select
                value={m.station_id ?? ""}
                onChange={(e) => onAssign(m.id, e.target.value || null)}
                className="bg-secondary border border-border rounded-md px-2 py-1 text-xs">
                <option value="">— no station —</option>
                {(stations ?? []).map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
              </select>
              <button onClick={() => onDeleteMachine(m.id)} className="text-xs rounded-md border border-destructive text-destructive px-2 py-1 hover:bg-destructive/10">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}


// ---------------------------------------------------------------------------
// Company
// ---------------------------------------------------------------------------

function timeZoneList(current: string): string[] {
  let list: string[] = [];
  try {
    list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    list = [];
  }
  if (!list.length) list = ["UTC", "America/Toronto", "America/New_York", "Europe/Paris", "Africa/Casablanca"];
  return list.includes(current) ? list : [current, ...list];
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex gap-2">
        <input readOnly value={value} className="min-w-0 flex-1 bg-secondary border border-border rounded-md px-3 py-2 font-mono text-sm" />
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="shrink-0 px-3 py-2 rounded-md border border-border text-sm font-semibold hover:bg-accent"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function CompanySection() {
  const save = useServerFn(updateMyOrganization);
  const qc = useQueryClient();
  const org = currentOrg();
  const [name, setName] = useState(org?.name ?? "");
  const [timezone, setTimezone] = useState(org?.timezone ?? orgTz());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const zones = timeZoneList(timezone);

  if (!org) return null;

  async function onSave() {
    setBusy(true);
    setMsg(null);
    try {
      await save({ data: { name: name.trim(), timezone } });
      setCurrentOrg({ ...org!, name: name.trim(), timezone });
      await qc.invalidateQueries({ queryKey: ["my-role"] });
      setMsg({ kind: "ok", text: "Saved." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <h2 className="text-xl font-bold">Company</h2>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="bg-secondary border border-border rounded-md px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">Plant time zone</span>
        <select
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className="bg-secondary border border-border rounded-md px-3 py-2"
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">
          Used for shifts, daily reports and notification times.
        </span>
      </label>
      <button
        onClick={onSave}
        disabled={busy || name.trim().length < 2}
        className="self-start px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-50"
      >
        {busy ? "Saving…" : "Save"}
      </button>
      {msg && (
        <div className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>{msg.text}</div>
      )}

      <hr className="border-border" />
      <p className="text-sm text-muted-foreground">
        Shop-floor devices (machines, stations, technicians' phones, kiosk) ask for the company code once.
        Share it, or open these links on the device:
      </p>
      <CopyField label="Company code" value={org.slug} />
      <CopyField label="Sign-in link" value={`${origin}/auth?org=${org.slug}`} />
      <CopyField label="Kiosk link" value={`${origin}/kiosk?org=${org.slug}`} />
    </section>
  );
}

function MaintainxSection() {
  const load = useServerFn(getIntegrationsAdmin);
  const save = useServerFn(setMaintainxApiKey);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["integrations"], queryFn: () => load() });
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function submit(apiKey: string | null) {
    setBusy(true);
    setMsg(null);
    try {
      await save({ data: { apiKey } });
      setKey("");
      await qc.invalidateQueries({ queryKey: ["integrations"] });
      setMsg({ kind: "ok", text: apiKey ? "MaintainX connected." : "MaintainX disconnected." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-2 border-border rounded-xl p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">MaintainX</h2>
        <span
          className={`text-xs font-bold uppercase rounded px-2 py-1 ${
            data?.maintainx.connected ? "bg-status-running/15 text-status-running" : "bg-secondary text-muted-foreground"
          }`}
        >
          {data?.maintainx.connected ? `Connected ${data.maintainx.hint ?? ""}` : "Not connected"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Optional. With an API key, closed repairs create a closed work order in MaintainX, PMs can import work
        orders, and you can dispatch MaintainX work orders to technicians. Get a key in MaintainX → Settings →
        Integrations → API.
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">API key</span>
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={data?.maintainx.connected ? "Enter a new key to replace it" : "Paste the API key"}
          autoComplete="off"
          className="bg-secondary border border-border rounded-md px-3 py-2 font-mono text-sm"
        />
      </label>
      <div className="flex gap-2">
        <button
          onClick={() => submit(key.trim())}
          disabled={busy || key.trim().length < 10}
          className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-50"
        >
          {busy ? "Checking…" : "Save key"}
        </button>
        {data?.maintainx.connected && (
          <button
            onClick={() => submit(null)}
            disabled={busy}
            className="px-5 py-2 rounded-md border border-border font-semibold disabled:opacity-50"
          >
            Disconnect
          </button>
        )}
      </div>
      {msg && (
        <div className={`text-sm ${msg.kind === "ok" ? "text-status-running" : "text-destructive"}`}>{msg.text}</div>
      )}
    </section>
  );
}

function SheetsAvailability() {
  const load = useServerFn(getIntegrationsAdmin);
  const { data } = useQuery({ queryKey: ["integrations"], queryFn: () => load() });
  if (!data || data.googleSheets.available) return null;
  return (
    <p className="text-sm rounded-md border border-border bg-secondary px-3 py-2 text-muted-foreground">
      Google Sheets export is not enabled on this Karios server yet. You can save a Sheet ID now; it will be used
      once the export is enabled.
    </p>
  );
}
