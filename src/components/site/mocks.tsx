// Product previews for the marketing site. They reproduce the real Karios
// screens with neutral, made-up equipment names (no customer data).
import { Bell, Check, ClipboardList, Search, Siren, Timer, Wrench } from "lucide-react";
import { KariosLogo } from "@/components/brand/KariosLogo";
import { cn } from "@/lib/utils";

type St = "down" | "repair" | "pm" | "running";
const ST: Record<St, { label: string; cls: string }> = {
  down: { label: "Down", cls: "bg-[#fdecec] text-[#c62828]" },
  repair: { label: "Under repair", cls: "bg-[#fff3e0] text-[#c76a00]" },
  pm: { label: "In PM", cls: "bg-[#e8f0fb] text-[#1565c0]" },
  running: { label: "Running", cls: "bg-[#e8f5e9] text-[#2e7d32]" },
};

function Pill({ s }: { s: St }) {
  return (
    <span className={cn("inline-flex h-[18px] items-center gap-1 whitespace-nowrap rounded-sm px-1.5 text-[9px] font-semibold uppercase tracking-wide", ST[s].cls)}>
      <span className="size-[5px] rounded-full bg-current" />
      {ST[s].label}
    </span>
  );
}

/** Browser-window frame around a preview. */
export function Frame({ children, className, url = "karios.ca/app" }: { children: React.ReactNode; className?: string; url?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-[#d5dbe1] bg-white shadow-[0_30px_60px_-20px_rgba(28,39,51,0.35)]", className)}>
      <div className="flex items-center gap-1.5 border-b border-[#e6eaee] bg-[#f6f8fa] px-3 py-2">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="mx-auto rounded bg-white px-3 py-0.5 text-[10px] text-[#7b8896]">{url}</span>
      </div>
      {children}
    </div>
  );
}

const ROWS: [string, string, St, string, string, string, string][] = [
  ["Press 04", "Presses", "down", "13:04", "8 min", "—", "Stuck / jammed · Feeder"],
  ["CNC 12", "Machining", "repair", "12:36", "36 min", "D. Novak", "Leak · Coolant pump"],
  ["Paint Line 2", "Finishing", "pm", "11:00", "2 h 12", "S. Patel, R. Chen", "PM · Filter change"],
  ["Press 01", "Presses", "running", "08:41", "", "", ""],
  ["Robot Cell 3", "Assembly", "running", "07:55", "", "", ""],
  ["Conveyor 07", "Logistics", "running", "Yesterday", "", "", ""],
  ["CNC 05", "Machining", "running", "10:17", "", "", ""],
  ["Packaging Line 1", "Packaging", "running", "09:52", "", "", ""],
  ["Overhead Crane 2", "Handling", "running", "Fri 27", "", "", ""],
];

/** The supervisor cockpit (hero image). */
export function CockpitMock() {
  return (
    <Frame>
      <div className="flex h-8 items-center gap-3 bg-[#1c2733] px-3 text-[10px] text-[#dfe6ee]">
        <KariosLogo tone="light" className="h-4 w-4" />
        <b className="text-white">Karios</b>
        <span className="ml-3 hidden h-5 w-56 items-center gap-1.5 rounded-sm border border-[#34465a] bg-[#263445] px-2 text-[#8fa0b2] sm:flex">
          <Search className="size-3" /> Search machines, technicians…
        </span>
        <span className="ml-auto rounded-sm border border-[#34465a] px-2 py-0.5">● Northfield Plant</span>
        <Bell className="size-3.5 text-[#b9c5d2]" />
      </div>
      <div className="grid grid-cols-[96px_1fr] text-[#17212b]">
        <div className="hidden border-r border-[#e6eaee] py-2 text-[9px] text-[#4a5866] sm:block">
          {["Cockpit", "Breakdowns", "Equipment", "Work orders", "Preventive", "Technicians", "Reports"].map((l, i) => (
            <div key={l} className={cn("px-2.5 py-1.5", i === 0 && "border-l-2 border-[#0b6e8a] bg-[#e3f1f5] font-semibold text-[#085a71]")}>
              {l}
            </div>
          ))}
        </div>
        <div className="col-span-2 min-w-0 bg-[#eef1f4] p-2.5 sm:col-span-1">
          <div className="mb-2 grid grid-cols-3 overflow-hidden rounded border border-[#d5dbe1] bg-white sm:grid-cols-6">
            {[
              ["Machines down", "1", true],
              ["Availability", "97.4%"],
              ["MTTA", "9 min"],
              ["MTTR", "21 min"],
              ["MTBF", "54.6 h"],
              ["On shift", "6 / 9"],
            ].map(([l, v, alert]) => (
              <div key={l as string} className={cn("border-r border-[#e6eaee] px-2 py-1.5", alert && "bg-[#fdecec]")}>
                <div className="text-[7px] font-semibold uppercase tracking-wider text-[#7b8896]">{l}</div>
                <div className={cn("font-mono text-[13px] font-semibold", alert && "text-[#c62828]")}>{v}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-2 lg:grid-cols-[1fr_150px]">
            <div className="overflow-hidden rounded border border-[#d5dbe1] bg-white">
              <div className="border-b border-[#e6eaee] px-2 py-1.5 text-[10px] font-semibold">Equipment status</div>
              <table className="w-full text-[9px]">
                <thead>
                  <tr className="bg-[#f6f8fa] text-left text-[7px] uppercase tracking-wider text-[#7b8896]">
                    <th className="px-2 py-1">Machine</th>
                    <th className="hidden px-2 py-1 sm:table-cell">Category</th>
                    <th className="px-2 py-1">Status</th>
                    <th className="px-2 py-1">Since</th>
                    <th className="px-2 py-1 text-right">Duration</th>
                    <th className="hidden px-2 py-1 md:table-cell">Issue</th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((r) => (
                    <tr key={r[0]} className="border-t border-[#eef1f4]">
                      <td className="px-2 py-[5px] font-semibold">{r[0]}</td>
                      <td className="hidden px-2 text-[#7b8896] sm:table-cell">{r[1]}</td>
                      <td className="px-2"><Pill s={r[2]} /></td>
                      <td className="px-2 font-mono">{r[3]}</td>
                      <td className={cn("px-2 text-right font-mono font-semibold", r[2] === "down" && "text-[#c62828]", r[2] === "repair" && "text-[#c76a00]")}>{r[4]}</td>
                      <td className="hidden max-w-[120px] truncate px-2 text-[#7b8896] md:table-cell">{r[6]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="hidden overflow-hidden rounded border border-[#d5dbe1] border-t-[3px] border-t-[#c62828] bg-white lg:block">
              <div className="border-b border-[#e6eaee] px-2 py-1.5 text-[10px] font-semibold">Open breakdowns</div>
              <div className="px-2 py-2">
                <div className="flex items-center gap-1 text-[10px] font-semibold">
                  Press 04 <span className="ml-auto font-mono text-[#c62828]">08:12</span>
                </div>
                <div className="text-[8px] text-[#7b8896]">Stuck / jammed · Feeder</div>
                <div className="mt-1.5 flex gap-1">
                  <span className="rounded-sm bg-[#0b6e8a] px-1.5 py-0.5 text-[8px] font-medium text-white">Assign</span>
                  <span className="rounded-sm border border-[#d5dbe1] px-1.5 py-0.5 text-[8px]">Open</span>
                </div>
                <div className="mt-1.5 flex items-center gap-1 text-[8px] text-[#c76a00]">
                  <Timer className="size-2.5" /> Escalation in 01:48
                </div>
              </div>
              <div className="border-t border-[#eef1f4] px-2 py-2">
                <div className="flex items-center text-[10px] font-semibold">
                  CNC 12 <span className="ml-auto font-mono text-[#c76a00]">36:05</span>
                </div>
                <div className="text-[8px] text-[#7b8896]">Leak · D. Novak on it</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** Technician phone with lock-screen alerts. */
export function PhoneMock({ className }: { className?: string }) {
  return (
    <div className={cn("w-[250px] rounded-[38px] bg-[#0f141a] p-2.5 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.5)]", className)}>
      <div className="relative overflow-hidden rounded-[30px] bg-gradient-to-b from-[#2b3f55] to-[#1c2733] px-3 pb-10 pt-10 text-white">
        <div className="absolute left-1/2 top-2.5 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
        <div className="text-center text-[44px] font-light leading-none">13:04</div>
        <div className="mt-1 text-center text-[11px] text-white/70">Monday 30 November</div>
        <div className="mt-6 space-y-2">
          <Notif title="Press 04 DOWN" line="at 13:04 · Stuck / jammed · Feeder" />
          <Notif title="WO-000117 assigned to you" line="Replace worn feeder rollers" />
        </div>
        <div className="mt-8 text-center text-[10px] text-white/60">Tap to acknowledge</div>
      </div>
    </div>
  );
}

function Notif({ title, line }: { title: string; line: string }) {
  return (
    <div className="rounded-2xl bg-white/95 p-2.5 text-[#17212b]">
      <div className="flex items-center gap-1.5 text-[9px] font-semibold text-[#5c6b78]">
        <KariosLogo className="h-3.5 w-3.5" /> KARIOS <span className="font-normal text-[#8a97a4]">now</span>
      </div>
      <div className="mt-1 text-[12px] font-semibold">{title}</div>
      <div className="text-[10px] text-[#5c6b78]">{line}</div>
    </div>
  );
}

/** Operator station: declare a breakdown. */
export function StationMock({ className }: { className?: string }) {
  const symptoms = ["Won't start", "Strange noise", "Leak", "Smoke / burning", "Alarm / error", "Stuck / jammed"];
  return (
    <div className={cn("rounded-2xl bg-[#11161d] p-3 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.5)]", className)}>
      <div className="rounded-xl bg-[#1d2430] p-4 text-white">
        <div className="text-center text-[10px] uppercase tracking-widest text-white/50">What's happening?</div>
        <div className="mt-0.5 text-center text-lg font-black tracking-wider">PRESS 04</div>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {symptoms.map((s) => (
            <div key={s} className={cn("rounded-lg px-2 py-2.5 text-center text-[11px] font-bold", s === "Stuck / jammed" ? "bg-[#c62828] text-white ring-2 ring-white/70" : "bg-[#2a3341] text-white/90")}>
              {s}
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <div className="rounded-lg bg-[#e13b2d] py-2.5 text-center text-xs font-black tracking-wider">DECLARE</div>
          <div className="rounded-lg bg-[#2a3341] py-2.5 text-center text-xs font-black tracking-wider text-white/80">CANCEL</div>
        </div>
      </div>
    </div>
  );
}

/** Wall display heatmap. */
export function HeatmapMock({ className }: { className?: string }) {
  const tiles: [string, St, number][] = [
    ["Press 04", "down", 4],
    ["CNC 12", "repair", 3],
    ["Press 01", "running", 1],
    ["Press 02", "running", 1],
    ["CNC 05", "running", 1],
    ["CNC 07", "running", 1],
    ["Robot 3", "running", 1],
    ["Conveyor 7", "running", 1],
    ["Paint 2", "pm", 1],
    ["Pack 1", "running", 1],
    ["Crane 2", "running", 1],
    ["Weld 4", "running", 1],
  ];
  const color: Record<St, string> = { down: "bg-[#b8322a]", repair: "bg-[#c5951d] text-[#1f2937]", pm: "bg-[#2e6fb5]", running: "bg-[#2f8a58]" };
  return (
    <div className={cn("rounded-xl bg-[#11161d] p-2 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.5)]", className)}>
      <div className="mb-1.5 flex items-center px-1 text-[10px] font-black uppercase text-white">
        <KariosLogo tone="light" className="mr-1.5 h-3.5 w-3.5" /> Northfield · Live
        <span className="ml-auto font-mono font-normal text-white/70">13:12:40</span>
      </div>
      <div className="grid auto-rows-[38px] grid-cols-6 gap-1">
        {tiles.map(([n, s, w]) => (
          <div
            key={n}
            className={cn("flex flex-col justify-center rounded-sm px-1.5 text-white", color[s], w === 4 && "col-span-2 row-span-2", w === 3 && "col-span-2")}
          >
            <span className="text-[9px] font-black uppercase leading-tight">{n}</span>
            {s === "down" && <span className="font-mono text-[11px]">08:12</span>}
            {s === "repair" && <span className="font-mono text-[10px]">36:05</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Work order list. */
export function WorkOrdersMock({ className }: { className?: string }) {
  const rows: [string, string, string, string, string][] = [
    ["WO-000117", "Replace worn feeder rollers", "Urgent", "S. Patel", "In progress"],
    ["WO-000116", "Install guard on outfeed conveyor", "High", "C. Roy", "Open"],
    ["WO-000115", "Monthly lubrication round", "Medium", "R. Chen", "Open"],
    ["WO-000114", "Calibrate vision sensor", "Medium", "J. Lee", "On hold"],
    ["WO-000113", "Add pressure gauge to air manifold", "Low", "Unassigned", "Open"],
  ];
  return (
    <Frame className={className} url="karios.ca/app/work-orders">
      <div className="p-3 text-[#17212b]">
        <div className="mb-2 flex items-center gap-2">
          <ClipboardList className="size-4 text-[#0b6e8a]" />
          <b className="text-sm">Work orders</b>
          <span className="ml-auto rounded bg-[#0b6e8a] px-2 py-1 text-[10px] font-semibold text-white">+ New work order</span>
        </div>
        <table className="w-full text-[10px]">
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]} className="border-t border-[#eef1f4]">
                <td className="py-1.5 pr-2 font-mono text-[#0b6e8a]">{r[0]}</td>
                <td className="truncate py-1.5 pr-2 font-medium">{r[1]}</td>
                <td className={cn("py-1.5 pr-2", r[2] === "Urgent" && "font-semibold text-[#c62828]", r[2] === "High" && "font-semibold text-[#c76a00]")}>{r[2]}</td>
                <td className="hidden py-1.5 pr-2 sm:table-cell">{r[3]}</td>
                <td className="py-1.5 text-right">
                  <span className="rounded-sm bg-[#eef1f4] px-1.5 py-0.5 text-[9px] font-semibold uppercase">{r[4]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

/** Checklist card (work order detail on a phone). */
export function ChecklistMock({ className }: { className?: string }) {
  const items: [string, boolean][] = [
    ["Lock out / tag out", true],
    ["Replace feeder rollers", true],
    ["Re-tension drive belt", false],
    ["Test run with operator", false],
  ];
  return (
    <div className={cn("rounded-xl border border-[#d5dbe1] bg-white p-4 shadow-lg", className)}>
      <div className="flex items-center gap-2 text-xs">
        <span className="font-mono font-semibold text-[#0b6e8a]">WO-000117</span>
        <span className="rounded-sm bg-[#fff3e0] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#c76a00]">In progress</span>
      </div>
      <div className="mt-1.5 text-sm font-semibold">Replace worn feeder rollers</div>
      <div className="mt-3 space-y-1.5">
        {items.map(([l, d]) => (
          <div key={l} className="flex items-center gap-2 rounded border border-[#e6eaee] px-2.5 py-1.5 text-xs">
            <span className={cn("grid size-4 place-items-center rounded-sm border", d ? "border-[#2e7d32] bg-[#2e7d32] text-white" : "border-[#c4ccd4]")}>{d && <Check className="size-3" />}</span>
            <span className={d ? "text-[#8a97a4] line-through" : ""}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const STEP_ICONS = { Siren, Bell, Timer, Wrench, ClipboardList };
