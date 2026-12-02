import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMachinePreferences, setMachinePreferences } from "@/lib/tech-notify.functions";
import { fetchTechnicians } from "@/lib/technicians";

import { tx } from "@/lib/i18n";
export function MachinePreferredTechs({ machineId }: { machineId: number }) {
  const getPrefs = useServerFn(getMachinePreferences);
  const savePrefs = useServerFn(setMachinePreferences);

  const { data: techs } = useQuery({
    queryKey: ["preferred-techs-all"],
    queryFn: fetchTechnicians,
    staleTime: 60_000,
  });
  const activeTechs = (techs ?? []).filter((t) => t.active);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getPrefs({ data: { machineId } })
      .then((r) => {
        if (!mounted) return;
        setSelected(new Set(r.technicianIds));
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      mounted = false;
    };
  }, [machineId, getPrefs]);

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await savePrefs({ data: { machineId, technicianIds: [...selected] } });
      setMsg(tx("Saved"));
      setTimeout(() => setMsg(null), 2000);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : tx("Failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-6 w-full max-w-md rounded-xl border-2 border-border p-4 text-left">
      <h3 className="text-sm font-semibold mb-1">{tx("Preferred technicians")}</h3>
      <p className="text-xs text-muted-foreground mb-3">
        {tx("Notified first for this machine. If none of them is available, every available technician is eligible. Leave empty to use the whole team.")}
      </p>
      {!loaded ? (
        <div className="text-xs text-muted-foreground">{tx("Loading…")}</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            {activeTechs.length === 0 && (
              <div className="text-xs text-muted-foreground">{tx("No active technicians.")}</div>
            )}
            {activeTechs.map((t) => {
              const on = selected.has(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggle(t.id)}
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-md border transition ${
                    on
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background border-border hover:bg-accent"
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={save}
              disabled={saving}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-bold disabled:opacity-50"
            >
              {saving ? "…" : tx("Save")}
            </button>
            {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
          </div>
        </>
      )}
    </section>
  );
}
