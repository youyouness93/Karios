import { useMemo } from "react";
import { useMachines } from "@/hooks/use-machines";
import { categoriesOf, type Machine } from "@/lib/andon";
import { KioskTile } from "./KioskTile";

import { tx } from "@/lib/i18n";
export function KioskGrid() {
  const { data: machines, isLoading, error } = useMachines();

  const byCategory = useMemo(() => {
    const map = new Map<string, Machine[]>();
    for (const m of machines ?? []) {
      if (!map.has(m.category)) map.set(m.category, []);
      map.get(m.category)!.push(m);
    }
    return map;
  }, [machines]);

  const counts = useMemo(() => {
    let running = 0, down = 0, repair = 0;
    for (const m of machines ?? []) {
      if (m.status === "running") running++;
      else if (m.status === "down") down++;
      else repair++;
    }
    return { running, down, repair };
  }, [machines]);

  if (isLoading) return <div className="p-10 text-center text-muted-foreground">{tx("Loading…")}</div>;
  if (error) return <div className="p-10 text-center text-destructive">{(error as Error).message}</div>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-end gap-4 text-sm font-bold tracking-wider">
        <span className="text-[color:var(--status-emerald-solid)]">{tx("RUNNING")}{" "}{counts.running}</span>
        <span className="text-[color:var(--status-amber-solid)]">{tx("REPAIR")}{" "}{counts.repair}</span>
        <span className="text-[color:var(--status-red-solid)]">{tx("DOWN")}{" "}{counts.down}</span>
      </div>
      {categoriesOf(machines).map((cat) => {
        const list = byCategory.get(cat.key) ?? [];
        if (list.length === 0) return null;
        return (
          <section key={cat.key}>
            <h2 className="mb-3 text-xs font-black uppercase tracking-[0.3em] text-foreground/60">
              {cat.boardTitle} · {list.length}
            </h2>
            <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((m) => (
                <KioskTile key={m.id} machine={m} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
